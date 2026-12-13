"""RF-3D-02/03/04, RNF-05/07, SRS §7.2. Garage approaches and overlapping footprints."""
from types import SimpleNamespace
import unittest

from atlasgeo import shp, box, LineString
from paddock import keep_clear, loudon_duplicate


def course():
    footprint = box(-25., 0., 25., 12.)
    return SimpleNamespace(
        id=11, reserved=shp.Polygon(), track=LineString([(-50., -36.), (50., -36.)]),
        parts=lambda kinds: [({"name":"Pit boxes"}, footprint)],
        context={"features":[{"kind":"pit","points":[[-48., -10.], [48., -10.]]}]})


def trunk(x,z,kind="grove"):
    return [x,z,0,0,0,0,0,kind]


class PaddockTest(unittest.TestCase):
    def test_limit_to_the_side_facing_the_pits(self):
        site = course()
        behind, far, side = trunk(0,14.), trunk(0,-6.01), trunk(25.1,-3.)
        points = [trunk(-23,-2), behind, far, side, trunk(4,-5.99,"crown")]
        self.assertEqual(keep_clear(site,points),[behind,far,side])

    def test_observed_trees_are_preserved(self):
        fixed = [trunk(0,-1.,kind) for kind in ("inspection","row","point")]
        self.assertEqual(keep_clear(course(), [*fixed,trunk(0,-3.)]),fixed)

    def test_no_trim_for_unmapped_or_reserved_areas(self):
        site = course()
        points = [trunk(-10,-2)]
        site.reserved = box(-26,0,26,12)
        self.assertEqual(keep_clear(site,points),points)
        site.reserved = shp.Polygon()
        site.context["features"] = []
        self.assertEqual(keep_clear(site,points),points)
        self.assertEqual(keep_clear(course(),[]),[])

    def test_loudon_footprint_is_specific_to_a_single_mapped_feature(self):
        x,z,w,h = -107.54,-109.19,50.,1996.19/200
        p = box(x-w,z-h,x+w,z+h)
        source = {"source":"Overture"}
        self.assertTrue(loudon_duplicate(SimpleNamespace(id=129),source,p))
        self.assertFalse(loudon_duplicate(SimpleNamespace(id=125),source,p))
        self.assertFalse(loudon_duplicate(SimpleNamespace(id=129),{},p))
        self.assertFalse(loudon_duplicate(SimpleNamespace(id=129),source,box(x-w+1,z-h,x+w+1,z+h)))


if __name__=="__main__":
    unittest.main()
