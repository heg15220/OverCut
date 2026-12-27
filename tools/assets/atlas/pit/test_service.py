"""RF-SIM-12 RF-3D-03 SRS §7.2. The crews keep their room at every box."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlasgeo import LineString, np, shp
from pit import service

ROW = dict(points=[[x, 0.] for x in range(0, 301, 2)], side=1, kind="survey", boxStartM=60., boxEndM=240.)


def lane():
    return SimpleNamespace(service=service.strip(ROW), depth=service.depth("survey"))


class ServiceTest(unittest.TestCase):
    def test_strip_covers_the_whole_row(self):
        area, r = lane().service, service.RULE
        x0, z0, x1, z1 = area.bounds
        self.assertLessEqual(x0, 60-r["behindM"])
        self.assertGreaterEqual(x1, 240+r["aheadM"])
        self.assertAlmostEqual(max(abs(z0), abs(z1)), service.depth("survey"), delta=.02)
        self.assertLess(min(abs(z0), abs(z1)), .02)     # only the side of the garages

    def test_buildings_are_set_back_and_roofs_overhead_kept(self):
        L = lane()
        sign = np.sign(L.service.centroid.y)
        box = lambda a, b, lo, hi: [[a, sign*lo], [b, sign*lo], [b, sign*hi], [a, sign*hi]]
        site = SimpleNamespace(pit=L, context=dict(features=[
            dict(kind="building", points=box(50, 250, 3.6, 20), front=2),
            dict(kind="canopy", points=box(50, 250, 3., 6), min_height=4.),
            dict(kind="canopy", points=box(90, 96, 1., 4.)),
            dict(kind="barrier", points=[[0, 0], [9, 9]])]))
        service.clear(site)
        kinds = [f["kind"] for f in site.context["features"]]
        self.assertEqual(kinds, ["building", "canopy", "barrier"])
        self.assertEqual(site.setback["removed"], 1)
        house = shp.Polygon(site.context["features"][0]["points"])
        self.assertLess(house.intersection(L.service).area, .01)
        self.assertNotIn("front", site.context["features"][0])

    def test_trunks_leave_the_strip(self):
        sign = np.sign(lane().service.centroid.y)
        tree = lambda x, z, d, kind: (x, sign*z, 0, 9, d, kind, "", "point")
        items = [tree(100, 3, 4, "broad"), tree(100, 5.7, 4, "broad"), tree(100, 6.5, 4, "broad"),
                 tree(100, 6.5, 6, "conifer"), tree(20, 3, 4, "broad")]
        self.assertEqual(service.trees(ROW, items), [items[2], items[4]])


if __name__ == "__main__":
    unittest.main()
