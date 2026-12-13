"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Blender verification."""
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from atlasgeo import np, Venue, CACHE
from venues import gp_stands as pits


class TestPitSites(unittest.TestCase):
    def test_isolation(self):
        dummy = SimpleNamespace(id=31)
        pits.prepare(dummy)
        self.assertEqual(pits.build(dummy,None,{},[]),[])

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and Atlas cache")
    def test_meshes(self):
        import bpy
        import architecture
        from pit.deck import Lane
        from earthwork import Ground
        for code in pits.PLANS:
            with self.subTest(id=code),tempfile.TemporaryDirectory(dir=CACHE) as folder:
                site = Venue(code)
                site.pit = Lane(site)
                site.ground = Ground(site)
                site.height = site.ground.height
                before = len(site.context["features"])
                pits.prepare(site)
                pits.prepare(site)
                self.assertEqual(before-len(site.context["features"]),len(pits.REPLACE[code]))
                layer = bpy.data.collections.new("Pit test "+str(code))
                site.path = Path(folder)
                architecture.cladding(site)
                stats = dict(buildings=0,garages=0)
                results = pits.build(site,layer,stats,[])
                info = stats["gpPits"]
                print(code,info,flush=True)
                self.assertGreater(info["pitAxisM"],site.pit.half+.74)
                self.assertGreater(info["trackAxisM"],site.width*.5+1.1)
                self.assertGreater(info["triangles"],1400)
                self.assertLess(info["triangles"],70000)
                self.assertEqual(sum(m["triangles"] for m in results),info["triangles"])
                for mesh in results:
                    name = mesh["name"]
                    idx = np.fromfile(site.path/(name+".index"),"<u4").reshape(-1,3)
                    v = np.fromfile(site.path/(name+".position"),"<f4").reshape(-1,3)
                    a,b,c = v[idx].transpose((1,0,2))
                    self.assertTrue(np.all(np.linalg.norm(np.cross(a-b,a-c),axis=1)>1.e-6),name)
                    if name.endswith("signs"):
                        self.assertEqual(len(idx),info["modules"]*2)


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestPitSites))
    if not result.wasSuccessful():
        raise AssertionError("Pit building regression")
