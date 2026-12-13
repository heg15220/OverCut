"""SRS §7.2 RF-3D-02/03/04. Run in Blender for the INEGI and mesh checks."""
import json
from pathlib import Path
import shutil
import sys
import unittest
from types import SimpleNamespace

sys.dont_write_bytecode = True
ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS),str(CACHE/"atlas-libs"),str(CACHE/"atlas-ortho-libs")]
from atlasgeo import np, Venue
from venues import mexico as mx


def _example_site():
    return SimpleNamespace(id=9,site=dict(heightBase=2230),lon=-99.0925,lat=19.40611,
                           lidar=SimpleNamespace(present=True,historic=False))


class TestMexico(unittest.TestCase):
    def test_scope_and_repeat(self):
        site = SimpleNamespace(id=37)
        trees = [[0,0]]
        self.assertIs(mx.filter_trees(site,trees),trees)
        mx.prepare(site)
        self.assertEqual(mx.build(site,None,{},[]),[])
        site = _example_site()
        self.assertEqual(mx.build(site,None,dict(mexico={}),[]),[])
        site.lidar.historic = True
        self.assertIs(mx.filter_trees(site,trees),trees)
        mx.prepare(site)
        self.assertFalse(hasattr(site,"mexico"))

    def test_frame(self):
        xz = np.array([[-264.21,5.84],[36.16,49.14]])
        np.testing.assert_allclose(mx._local(xz),[[0,0],[303.4749,0]],atol=.0001)
        np.testing.assert_allclose(mx._world(mx._local(xz)),xz)
        self.assertIn("INEGI",mx.CREDIT)
        self.assertIn("ODbL",mx.LICENSE)
        self.assertTrue(any("mexicogp.mx" in url for url in mx.SOURCES))

    def test_only_inferred_peaks_over_the_apron_and_covers(self):
        def tree(u,v,kind):
            return [*mx._world((u,v)),0,0,0,0,0,kind]
        keep = [tree(145,27,"mapped"), tree(223,-65,"grove"),
                tree(202,-86,"crown"),tree(140,46,"grove")]
        blocked = [tree(145,27,"grove"),tree(121,-6.3,"crown"),
                   tree(232,-55,"grove"),tree(65,-71,"crown")]
        self.assertEqual(mx.filter_trees(_example_site(),keep+blocked),keep)

    def test_no_second_canopy(self):
        def front(u):
            x,z = mx._world([u,-57.2])
            return dict(f=dict(x=x,z=z))
        stand = dict(slices=[front(215),front(38)],roof=True)
        self.assertIsNone(mx._cover(None,*mx.COVERS[0],[stand]))
        with self.assertRaises(ValueError):
            mx._cover(None,*mx.COVERS[0],[stand,stand])

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and venue 9")
    def test_preserve_originals_and_verify_export(self):
        import bpy
        from earthwork import Ground
        site = Venue(9)
        site.ground = Ground(site)
        site.height = site.ground.height
        old = site.context
        baseline = json.loads((site.path/"blender.json").read_bytes())
        stands = baseline["stands"]
        # Reuse actual spectator geometry whether the source is a fresh
        # generic bake or the detailed bake which set the two roof flags.
        custom = {s["stand"] for s in baseline["stats"].get("mexico",{}).get("canopies",[])}
        for s in stands:
            if s["id"] in custom:
                s["roof"] = False
        seats = [(s["id"],s["rows"],s["seats"]) for s in stands]
        original = site.path
        site.path = CACHE/"atlas-remote-qa13"/"mx-unit"
        site.path.mkdir(parents=True,exist_ok=True)
        shutil.copy2(original/"garage.png",site.path/"garage.png")
        mx.prepare(site)
        mx.prepare(site)
        self.assertEqual(len(old["features"])-len(site.context["features"]),5)
        self.assertEqual(set(site.mexico["removed"]),set(mx.TARGETS)-{"paddock"})
        lane = site.mexico["removed"]["lane"]
        self.assertAlmostEqual(lane["areaM2"],237.06,delta=.1)
        self.assertGreater(lane["samples"],150)
        self.assertLess(lane["p90M"],1)
        self.assertFalse(any(mx._signature(f)[0] for f in site.context["features"]))
        self.assertEqual(sum(mx._signature(f)[0]=="lane" for f in old["features"]),1)
        layer = bpy.data.collections.new("Mexico detailed pit test")
        bpy.context.scene.collection.children.link(layer)
        stats = dict(buildings=0,garages=0)
        groups = mx.build(site,layer,stats,stands)
        self.assertEqual(mx.build(site,layer,stats,stands),[])
        self.assertEqual([stats["buildings"],stats["garages"]],[1,1])
        self.assertEqual([(s["id"],s["rows"],s["seats"]) for s in stands],seats)
        m = stats["mexico"]
        self.assertEqual((m["garages"],m["lengthM"],m["control"]),(33,300,"west"))
        self.assertEqual((m["clubModules"],m["clubLevels"]),(6,2))
        self.assertAlmostEqual(m["mainRoofM"],14.84,delta=.08)
        self.assertEqual(len(m["rooftopStripsM"]),7)
        self.assertEqual(len(m["canopies"]),2)
        for cover in m["canopies"]:
            self.assertTrue(next(s for s in stands if s["id"]==cover["stand"])["roof"])
            self.assertGreater(max(cover["aboveGroundM"]),22)
            self.assertGreater(min(cover["aboveGroundM"]),19)
        self.assertGreater(m["clearance"]["pitAxisM"],8.8)
        self.assertGreater(m["clearance"]["trackAxisM"],23)
        self.assertLess(m["triangles"],20000)
        self.assertEqual(len(groups),6)
        for group in groups:
            name = group["name"]
            v = np.fromfile(site.path/(name+".position"),dtype="<f4").reshape(-1,3)
            idx = np.fromfile(site.path/(name+".index"),dtype="<u4").reshape(-1,3)
            a,b,c = v[idx].transpose((1,0,2))
            area = np.linalg.norm(np.cross(a-b,a-c),axis=1)*.5
            self.assertTrue(np.all(np.isfinite(area)&(area>1e-6)))
            uv = mx._local(v[:,[0,2]])
            if name.endswith("shutters"):
                # Separate the 33 front openings from their rear roll-up doors.
                front = uv[uv[:,1]<5].reshape(-1,4,2)
                np.testing.assert_allclose(front[:,:,0].mean(axis=1),37+8*np.arange(33),atol=.001)
            if name.endswith("fabric"):
                self.assertTrue(np.all((uv[:,0]<219.01)|(uv[:,0]>225.99)))
                self.assertTrue(np.all(v[:,1]>18.5))


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestMexico))
    if not result.wasSuccessful():
        raise AssertionError("Mexico pit regressions")
