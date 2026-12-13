"""SRS §7.2 RF-3D-02/03/04. Run in Blender for the two full mesh checks."""
import gc
import json
from pathlib import Path
import sys
import unittest
from types import SimpleNamespace

sys.dont_write_bytecode = True
ATLAS = Path(__file__).resolve().parents[1]
CACHE = ATLAS.parent / ".cache"
sys.path[:0] = [str(ATLAS),str(CACHE/"atlas-libs"),str(CACHE/"atlas-ortho-libs")]
from atlasgeo import Venue, np
from venues import nuerburgring as ring
from venues import sightlines


def _venue(number):
    return SimpleNamespace(id=number,lon=6.9475,lat=50.33556,
        lidar=SimpleNamespace(present=True,ground=True,historic=False))


def _peak(pair,u,v,h=24.,category="grove",measured=True):
    return [*(pair[0]+np.array([u,v])@ring._basis(pair)),0,h,6.,"broad",
            "#364134",category,measured,False]


class TestNuerburgring(unittest.TestCase):
    def test_only_matching_sectors(self):
        main = np.array([ring.A,ring.B])
        for number in (70,94):
            venue = _venue(number)
            self.assertEqual(ring.riser(venue,main,.54),.38)
            self.assertEqual(ring.riser(venue,main[::-1],.54),.38)
            self.assertEqual(ring.riser(venue,main+.2,.32),.32)
            self.assertEqual(ring.riser(venue,main+20,.54),.54)
            self.assertEqual(ring.riser(venue,ring.T4,.54),.41 if number==94 else .54)
            self.assertEqual(ring.riser(venue,ring.T4A[::-1],.54),.365 if number==94 else .54)
            self.assertEqual(ring.build(venue,None,{},[]),[])
            venue.lidar.historic = True
            for pair in (main,ring.T4,ring.T4A):
                self.assertEqual(ring.riser(venue,pair,.54),.54)
        self.assertEqual(ring.riser(_venue(105),ring.T4,.53),.53)

    def test_filter_mapped_trees_and_real_clearings(self):
        site = _venue(94)
        suppress = [_peak(ring.T4,2,31.7),_peak(ring.T4,162.4,37.),
                    _peak(ring.T4,197.4,41.8,40.),_peak(ring.T4A,27.4,12.4,15.46)]
        keep = [_peak(ring.T4,2,31.7,category=category)
                for category in ("row","point","vicmap","inspection")]
        keep += [_peak(ring.T4,2,31.7,measured=False),_peak(ring.T4,198,33,6.),
                 _peak(ring.T4,178,61,24.),_peak(ring.T4A,15.9,20.4,4.92)]
        trees = suppress+keep
        self.assertEqual(ring.filter_trees(site,trees),keep)
        self.assertEqual(sightlines.filter_trees(site,trees),keep)
        self.assertEqual(ring.filter_trees(site,keep),keep)
        self.assertIs(ring.filter_trees(_venue(70),trees),trees)
        site.lat += .01
        self.assertIs(ring.filter_trees(site,trees),trees)

    def test_repeat_and_existing_roof(self):
        site = _venue(94)
        both = [dict(f=dict(x=x,z=z)) for x,z in (ring.A,ring.B)]
        s = dict(slices=both,roof=True)
        self.assertEqual(ring.build(site,None,{},[s]),[])
        self.assertEqual(ring.build(site,None,dict(nuerburgring={}),[s]),[])
        with self.assertRaises(ValueError):
            ring.build(site,None,{},[s,s])
        self.assertIn("LVermGeoRP",ring.CREDIT)
        self.assertIn("dl-de/by-2-0",ring.LICENSE)

    def _check_export(self,number):
        import bpy
        from earthwork import Ground
        import stands as seating
        venue = Venue(number)
        venue.ground = Ground(venue)
        venue.height = venue.ground.height
        # The source inputs are read-only. Redirect all Blender streams to
        # an independent QA directory before invoking either mesh builder.
        venue.path = CACHE/"atlas-remote-qa13"/f"nr-unit-{number}"
        venue.path.mkdir(parents=True,exist_ok=True)
        layer = bpy.data.collections.new(f"Roof check {number}")
        bpy.context.scene.collection.children.link(layer)
        stats = {}
        _,stands = seating.build(venue,layer,stats)
        prior = json.dumps([{k:v for k,v in s.items() if k!="roof"} for s in stands])
        groups = ring.build(venue,layer,stats,stands)
        self.assertEqual(len(groups),2)
        self.assertEqual(ring.build(venue,layer,stats,stands),[])
        self.assertEqual(json.dumps([{k:v for k,v in s.items() if k!="roof"} for s in stands]),prior)
        m = stats["nuerburgring"]
        json.dumps(m,allow_nan=False)
        self.assertGreater(m["roadClearanceM"],15.)
        self.assertLess(m["triangles"],11000)
        self.assertEqual(len(m["roofs"]),2)
        self.assertEqual(len(m["equipment"]),6)
        for k,r in enumerate(m["roofs"]):
            self.assertGreater(r["clearanceM"],2.)
            self.assertGreater(r["minRearGapM"],.09)
            self.assertLess(r["p90ResidualM"],1.)
            self.assertAlmostEqual(r["levelM"]+m["datumM"],(631.8,630.)[k],delta=.35)
        self.assertEqual([s["name"] for s in m["corners"]],["T4","T4a"] if number==94 else [])
        flags = {s["id"] for s in stands if s["roof"]}
        self.assertIn(m["stand"],flags)
        if number==94:
            straight,arc = m["corners"]
            self.assertGreater(straight["samples"],3300)
            self.assertLess(straight["p90ResidualM"],.12)
            self.assertEqual(straight["posts"],19)
            self.assertEqual(arc["posts"],7)
            self.assertTrue(np.all(np.diff(arc["levelsM"])>0))
            self.assertGreater(arc["samples"],850)
            for s in m["corners"]:
                self.assertIn(s["stand"],flags)
                self.assertGreater(s["clearanceM"],2.5)
                self.assertGreater(s["serviceGapM"],4.)
                self.assertGreater(s["seatGapM"],.35)
                self.assertEqual(s["posts"],len(s["mastLevelsM"]))
        for group in groups:
            name = group["name"]
            v = np.fromfile(venue.path/(name+".position"),dtype="<f4").reshape(-1,3)
            idx = np.fromfile(venue.path/(name+".index"),dtype="<u4").reshape(-1,3)
            a,b,c = v[idx].transpose((1,0,2))
            area = np.linalg.norm(np.cross(a-b,a-c),axis=1)*.5
            self.assertTrue(np.all(np.isfinite(area)&(area>1e-6)))

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and venue 70")
    def test_nordschleife(self):
        self._check_export(70)
        gc.collect()

    @unittest.skipUnless("bpy" in sys.modules,"requires Blender and venue 94")
    def test_grand_prix(self):
        self._check_export(94)
        gc.collect()


if __name__=="__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(TestNuerburgring))
    if not result.wasSuccessful():
        raise AssertionError("Nürburgring roof regressions")
