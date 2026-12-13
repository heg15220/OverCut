"""RF-3D-02/03/04 RNF-02/03/05/07 §7.2. Isolated tests on the six paddocks."""
from pathlib import Path
import tempfile
import sys
import unittest
from types import SimpleNamespace

sys.dont_write_bytecode=True
ATLAS=Path(__file__).resolve().parents[1]
CACHE=ATLAS.parent/".cache"
sys.path.insert(0,str(ATLAS))
from atlasgeo import np,shp,Venue,load,cv
from venues import open_pits as op


class OpenTests(unittest.TestCase):
    def test_isolation(self):
        site=SimpleNamespace(id=31)
        trees=[1,2]
        self.assertIs(op.filter_trees(site,trees),trees)
        op.prepare(site)
        self.assertEqual(op.build(site,None,{},[]),[])

    @unittest.skipUnless((CACHE/"atlas-stage/scene/92/frames.json").exists(),"requires Atlas cache")
    def test_registration(self):
        for i in op.SITES:
            with self.subTest(id=i):
                site=Venue(i)
                trees=load(site.path/"survey.json")["trees"]
                kept=op.filter_trees(site,trees)
                self.assertEqual([t for t in trees if t[7] in ("row","point")],
                                 [t for t in kept if t[7] in ("row","point")])
                site.site["revision"]="unmatched"
                with self.assertRaises(ValueError):
                    op.prepare(site)
                site.site["revision"]=op.SITES[i][0]
                op.prepare(site)
                op.prepare(site)
                self.assertEqual(len(site.open_pits),len(op.SITES[i][1]))

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and Atlas cache")
    def test_clearance(self):
        import bpy
        import stands
        import frontage
        from earthwork import Ground
        from pit.deck import Lane
        for i in op.SITES:
            with self.subTest(id=i),tempfile.TemporaryDirectory(dir=CACHE) as folder:
                site=Venue(i)
                site.pit=Lane(site)
                site.ground=Ground(site)
                site.height=site.ground.height
                op.prepare(site)
                layer=bpy.data.collections.new(f"Paddock {i}")
                bpy.context.scene.collection.children.link(layer)
                site.path=Path(folder)
                stats=dict(buildings=0)
                self.assertTrue(cv.imwrite(str(site.path/"bays.png"),frontage.garage_sheet()[:,:,::-1]))
                audience=[]
                if i==92:
                    _,audience=stands.build(site,layer,stats)
                objects=op.build(site,layer,stats,audience)
                self.assertEqual(op.build(site,layer,stats,audience),[])
                self.assertEqual(stats["buildings"],len(site.open_pits)-int(i==92))
                report=stats["openPits"]
                self.assertLess(report["triangles"],35000)
                self.assertGreater(report["triangles"],100)
                print(i,report["triangles"],report["roofHeightsM"],report.get("crossing"),report.get("frontstretch"))
                for item in objects:
                    n=item["name"]
                    xyz=np.fromfile(site.path/(n+".position"),"<f4").reshape(-1,3)
                    tri=np.fromfile(site.path/(n+".index"),"<u4").reshape(-1,3)
                    a,b,c=xyz[tri].transpose((1,0,2))
                    self.assertTrue(np.all(np.linalg.norm(np.cross(a-b,a-c),axis=1)>1.e-6),n)
                    faces=shp.polygons(xyz[tri][:,:,[0,2]])
                    test=shp.intersects(site.reserved,faces)|shp.intersects(site.pit.drive,faces)
                    if test.any():
                        self.assertIn(i,op.SPANS)
                        x=op.SPANS[i][0]
                        origin=site.frames[0,:2]+x*op.basis(site)[0]
                        k=np.linalg.norm(site.frames[:,:2]-origin,axis=1).argmin()
                        gap=np.min(xyz[tri[test],1])-site.frames[k,2]
                        self.assertGreater(gap,5.,n)


if __name__=="__main__":
    result=unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(OpenTests))
    if not result.wasSuccessful():
        raise AssertionError("Open paddock regression")
