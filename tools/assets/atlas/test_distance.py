"""RF-3D-02/03/04, RNF-02/03/05, SRS §7.2. Seam between independent elevation grids."""
from types import SimpleNamespace
import unittest

from distance import geometry, np


class DistanceTest(unittest.TestCase):
    def setUp(self):
        # Shuffled rim, including samples between the regular stations of the
        # inner DEM and two unrelated interior vertices very high above it.
        edge = np.array([[0, 0], [60, 0], [120, 0], [120, 60], [120, 120],
                         [60, 120], [0, 120], [0, 60], [8, 0], [120, 57],
                         [80, 90], [62, 60]], dtype="f8")
        h = np.array([3, 5, 6, 8, 7, 5, 5, 4, 3.5, 7.8, 800, 900])
        self.site = SimpleNamespace(id=1, origin=np.zeros(2), size=120, site=dict(heightBase=100),
                                    ground=SimpleNamespace(xz=edge, h=h))
        self.meta = dict(x=-260, z=-260, n=33, size=640, width=128, source="synthetic")
        self.heights = np.full((33, 33), 113., dtype="f4")

    def test_exact_rim_and_coverage(self):
        xyz, faces, uv, stats = geometry(self.site, self.meta, self.heights)
        self.assertEqual(stats["rimVertices"], 10)
        self.assertEqual(stats["textureStepM"], 5)
        self.assertEqual(stats["heightStepM"], 20)
        self.assertEqual(stats["datumOffsetM"], -8)
        self.assertTrue(np.allclose(uv * 640 - 260, xyz[:, :2]))
        self.assertTrue(np.all((0 <= uv) & (uv <= 1)))
        self.assertTrue(np.isfinite(xyz).all())
        for p, h in zip(self.site.ground.xz[:10], self.site.ground.h[:10]):
            values = xyz[(xyz[:, :2] == p).all(axis=1), 2]
            self.assertEqual(values.tolist(), [h])
        self.assertLess(xyz[:, 2].max(), 9)
        a, b, c = np.moveaxis(xyz[faces, :2], 1, 0)
        # Consistent normals and no overlap with the whole inner square.
        area = ((b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0]) - (c[:, 1]-a[:, 1])*(b[:, 0]-a[:, 0])) / 2
        self.assertGreater(area.min(), 0)
        self.assertAlmostEqual(area.sum(), 640**2 - 120**2)
        centres = (a+b+c) / 3
        self.assertFalse(np.any(np.all((0 < centres) & (centres < 120), axis=1)))

    def test_invalid_heights_never_reach_blender(self):
        for bad in (self.heights[:-1], self.heights * np.nan):
            with self.assertRaisesRegex(ValueError, "missing heights"):
                geometry(self.site, self.meta, bad)


if __name__ == "__main__":
    unittest.main()
