"""RF-SIM-12, RF-3D-02/03/04, RNF-05/07, SRS §7.2. Pure probes in metres."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / ".cache/atlas-libs"))
import numpy as np
from geometry_audit import Obstacles, Surface, patch_check, swept, widths


def triangle(y):
    return [[-10., -10., y], [20., -10., y], [-10., 20., y]]


class GeometryTest(unittest.TestCase):
    def test_pit_below_bridge_paint_and_building(self):
        names = ["terrain", "pit-lane", "pit-paint", "asphalt", "roof"]
        faces = np.array([triangle(h) for h in (-.02, .01, .02, 6., 12.)])
        s = Surface(faces, {name: [i, i+1] for i, name in enumerate(names)})
        y, cover, split = s.at(np.array([[1., 0.], [50., 2.]]), np.array([6., 8.]))
        self.assertAlmostEqual(y[0], .01)
        self.assertTrue(np.isnan(y[1]))
        self.assertEqual(list(cover), ["pit-lane", "missing"])
        self.assertEqual(list(split), [True, False])

    def test_swept_obstacles_exclude_pavement_paint_and_overpasses(self):
        wall = [[0., -5., 0.], [0., 5., 0.], [0., 0., 2.]]
        names = ["pit-lane", "pit-paint", "concrete", "bridge"]
        faces = np.array([wall, wall, wall, triangle(6.)])
        car = dict(front=2., rear=2., width=1.8, high=1.4)
        obstacles = Obstacles(faces, {name: [i, i+1] for i, name in enumerate(names)}, car)
        poses = np.zeros((2, 10))
        poses[:, 1] = [-4., 4.]
        poses[:, 3] = [np.pi-.01, -np.pi+.01]
        path, y, ground = swept(poses, np.zeros(2), np.zeros(2))
        self.assertLessEqual(np.max(abs(np.diff(path[:, 1]))), .3)
        self.assertTrue(np.all(np.cos(path[:, 3]) < -.99))
        hits = obstacles.hits(path, y, ground)
        for mask in hits.values():
            self.assertFalse(mask[0] or mask[-1])
            self.assertEqual(obstacles.materials(mask[len(mask)//2]), ["concrete"])
        self.assertGreater(np.count_nonzero(hits["body"]), np.count_nonzero(hits["core"]))

    def test_width_at_end_uses_tangent_and_both_sides(self):
        poses = np.zeros((2, 10))
        poses[:, 0] = poses[:, 1] = [0., 6.]
        poses[:, 2] = [-1., 1.]
        car = dict(front=3., rear=2., width=2.)
        pit = dict(side=1, path=[dict(x=0, y=0), dict(x=6, y=0)])
        fast, work = widths(poses, pit, car)
        np.testing.assert_allclose(fast, [2., 0.])
        np.testing.assert_allclose(work, [0., 2.])

    def test_wheels_use_signed_residual_per_corner(self):
        poses = np.zeros((1, 10))
        levels = np.zeros((1, 10))
        levels[0, 6:] = [.14, -.08, .02, -.03]
        axles = dict(front=1.8, rear=-1.8, frontHalf=.75, rearHalf=.72)
        deck = Surface(np.array([triangle(0.)]), {"pit-lane": [0, 1]})
        wheels = patch_check(poses, levels, axles, deck)
        np.testing.assert_allclose(wheels["x"][0], [1.8, 1.8, -1.8, -1.8])
        np.testing.assert_allclose(wheels["z"][0], [-.75, .75, -.72, .72])
        np.testing.assert_allclose(wheels["error"][0], levels[0, 6:])


if __name__ == "__main__":
    unittest.main()
