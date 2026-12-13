"""SRS §7.2 RF-3D-02/03 RNF-02/03/05. Offline roof evidence and orientation."""
import math
import os
from types import SimpleNamespace
import unittest

from atlasgeo import np, shp, Venue
from roofsurvey import fit


def sample(angle=.61, width=11, length=17, rise=2.2, noise=.08, kind="gable", step=1., seed=318):
    # Offset a rectangular test house from the laser grid in both axes.
    n = 72
    centre = np.array([-5.22,7.77])
    origin = centre+np.array([-n*.52,-n*.47])*step
    axis = np.array([math.cos(angle),math.sin(angle)])
    normal = np.array([-axis[1],axis[0]])
    ring = np.array([[-1,-1],[1,-1],[1,1],[-1,1]])
    points = centre+ring[:,0,None]*length/2*axis+ring[:,1,None]*width/2*normal
    row,col = np.indices((n,n))
    xy = (np.stack((col,row),axis=-1)+.5)*step+origin-centre
    u = xy@axis*2/length
    q = xy@normal*2/width
    shape = 1-np.abs(q)
    if kind == "flat":
        shape = np.zeros_like(shape)
    elif kind == "plane":
        shape = .5+.4*q+.12*u
    elif kind == "hip":
        shape = np.minimum(shape,(1-np.abs(u))*length/width)
    elif kind == "broken":
        shape = np.where(q>0,1-q,.3)
    elif kind == "half":
        shape = np.where(q>0,1-q,np.nan)
    elif kind == "vent":
        shape = np.where((np.abs(q)<.37)&(np.abs(u)<.3),1,0)
    elif kind == "step":
        shape = np.where(np.abs(q)>.52,.1,.88)
    elif kind == "across":
        shape = 1-np.abs(u)
    elif kind == "barrel":
        shape = 1-q*q
    elif kind == "off-centre":
        shape = 1-np.abs(q-.35)
    rng = np.random.default_rng(seed)
    height = 3+rise*shape+noise*rng.normal(size=q.shape)
    inside = (np.abs(q)<=1)&(np.abs(u)<=1)
    cloud = SimpleNamespace(
        present=True, indoor=False, historic=False, origin=origin, step=step, n=n,
        height=np.where(inside,height,0).astype("f4"), cls=np.where(inside,3,1).astype("u1"),
        info={"pointCount":int(inside.sum()),"hasClasses":True})
    return SimpleNamespace(epoch=False,lidar=cloud),shp.Polygon(points)


class RoofTest(unittest.TestCase):
    def test_long_axis_with_rotation_noise_and_fractional_origin(self):
        for step in (1.,.5):
            for angle in (0.,.57,1.53,2.4,-3.04):
                site,foot = sample(angle=angle,step=step)
                eave,rise = fit(site,foot)
                self.assertAlmostEqual(eave,3,delta=.1)
                self.assertAlmostEqual(rise,2.2,delta=.1)
                self.assertEqual((eave,rise),fit(site,foot))

    def test_clipped_spikes_and_missing_cells(self):
        site,foot = sample()
        grid = site.lidar.height
        cells = np.argwhere(grid>1)
        grid[tuple(cells[::15].T)] = 22.
        grid[tuple(cells[7::21].T)] = -9999
        site.lidar.cls[:] = 0  # Flight without explicit building classification.
        eave,rise = fit(site,foot)
        self.assertAlmostEqual(eave,3,delta=.15)
        self.assertAlmostEqual(rise,2.2,delta=.15)

    def test_reject_weak_wrong_axis_and_nonplanar_fits(self):
        for kind in ("flat","plane","hip","half","broken","vent","step","across","barrel","off-centre"):
            for angle in (0.,.5,1.53,2.4,-3.04):
                with self.subTest(kind=kind,angle=angle):
                    self.assertIsNone(fit(*sample(angle=angle,kind=kind)))
        for args in (dict(rise=.35),dict(rise=8),dict(noise=1),dict(width=4),dict(step=1.5)):
            self.assertIsNone(fit(*sample(**args)))

    def test_ground_and_tree_returns_never_form_roofs(self):
        for cls in (1,2):
            site,foot = sample()
            site.lidar.cls[:] = cls
            self.assertIsNone(fit(site,foot))

    def test_exclude_period_ground_only_or_nonlaser_data(self):
        for key,value in (("historic",True),("indoor",True),("present",False)):
            site,foot = sample()
            setattr(site.lidar,key,value)
            self.assertIsNone(fit(site,foot))
        for key in ("groundOnly","eraMismatch"):
            site,foot = sample()
            site.lidar.info[key] = True
            self.assertIsNone(fit(site,foot))
        site,foot = sample()
        site.epoch = True
        self.assertIsNone(fit(site,foot))
        site.epoch = False
        site.lidar.info = {"source":"photogrammetric DSM", "hasClasses":True}
        self.assertIsNone(fit(site,foot))

    def test_no_invented_roof_over_courtyard(self):
        site,foot = sample()
        centre = shp.affinity.scale(foot,.5,.5)
        self.assertIsNone(fit(site,foot.difference(centre)))

    @unittest.skipUnless(os.environ.get("ATLAS_CHECK_ROOFS")=="1","Requires Port Royal Geo inputs")
    def test_port_royal_grid(self):
        site = Venue(39)
        self.assertIn("3DEP",site.lidar.info["source"])
        count = accepted = 0
        for feature,foot in site.parts(("building",)):
            if feature.get("roof") or foot.area<3 or site.reserved.intersects(foot):
                continue
            distance = site.track.distance(foot)
            if distance>490 or (distance>250 and foot.area<28):
                continue
            shape = shp.orient_polygons(foot.simplify(.11 if distance<160 else .48,preserve_topology=True))
            result = fit(site,shape)
            count += 1
            if result:
                eave,rise = result
                self.assertTrue(1.65<=eave<=65 and .65<=rise<=7)
                accepted += 1
        self.assertGreater(accepted,0)
        self.assertLess(accepted,count)


if __name__=="__main__":
    unittest.main()
