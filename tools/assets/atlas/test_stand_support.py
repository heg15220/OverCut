"""SRS §7.2 RF-3D-02/03 RNF-05/07. Stand envelopes and overlapping footprints."""
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from atlasgeo import np, shp
import stand_support as support


def venue(peak=None,number=104):
    """A regular TIN with a narrow triangular crest/dip between support columns."""
    x = np.array([-1.,0.,1.61,1.63,1.65,4.,7.,9.,12.,16.,20.])
    z = np.array([-1.,0.,.17,.79,1.57,1.59,1.61,3.,5.,8.,12.])
    xx,zz = np.meshgrid(x,z)
    xyz = np.column_stack((xx.flat,zz.flat))
    a = np.arange(len(xyz)).reshape(xx.shape)[:-1,:-1].ravel()
    tri = np.vstack((np.stack((a,a+1,a+len(x)),axis=1),
                     np.stack((a+1,a+1+len(x),a+len(x)),axis=1)))
    h = np.zeros(len(xyz))
    if peak:
        mask = (xyz[:,0]==peak[0]) & (xyz[:,1]==peak[1])
        assert mask.sum() == 1
        h[mask] = peak[2]
    return SimpleNamespace(id=number,ground=SimpleNamespace(xz=xyz,h=h,triangles=tri))


def profile(n=5):
    front = np.column_stack((np.arange(n)*4.,np.zeros(n)))
    return front,np.tile([0.,1.],(n,1)),np.full(n,8),.8,np.full(n,.74),np.zeros(n),.32


class StandSupportTest(unittest.TestCase):
    def test_flat_terrain_unchanged(self):
        params = profile()
        b,f,r = support.fit(venue(),*params)
        np.testing.assert_array_equal(b,params[4])
        np.testing.assert_array_equal(f,params[5])
        self.assertEqual(r,params[6])

    def test_interior_peak_between_treads_and_columns(self):
        site = venue((1.63,1.59,2.4))
        terrain = site.ground
        copies = [a.copy() for a in (terrain.xz,terrain.h,terrain.triangles)]
        front,direct,w,pitch,base,fg,riser = profile()
        for step in (1,-1):
            sl = slice(None,None,step)
            b,f,r = support.fit(site,front[sl],direct[sl],w[sl],pitch,base[sl],fg[sl],riser)
            level = b[sl][0]+(b[sl][1]-b[sl][0])*1.63/4+r
            self.assertGreaterEqual(level,2.4+support.CLEARANCE-1e-8)
            self.assertLessEqual(abs(np.diff(b)).max(),4*.105+1e-7)
            np.testing.assert_array_equal(f,fg[sl])
        for before,after in zip(copies,(terrain.xz,terrain.h,terrain.triangles)):
            np.testing.assert_array_equal(before,after)
        np.testing.assert_array_equal(base,np.full(5,.74))

    def test_tapered_sector_and_full_ridge(self):
        site = venue()
        site.ground.h[site.ground.xz[:,1]==5.] = 4.
        front,direct,w,pitch,base,fg,riser = profile()
        w[-1] = 4
        w[:-1] = 14
        b,f,r = support.fit(site,front,direct,w,pitch,base,fg,riser)
        # 5 m lies on tread 6. The increased rise stays within existing limits.
        self.assertTrue(np.all(b[:-1]+6*r>=4+support.CLEARANCE-1.e-7))
        self.assertTrue(riser <= r <= .54)
        self.assertLessEqual(r-riser,.0261)
        self.assertTrue(np.all(b>=base))
        site.id = 43
        self.assertEqual(support.fit(site,front,direct,w,pitch,base,fg,riser)[2],riser)

    def test_front_dip_deepens_foundation_without_moving_seats(self):
        params = profile()
        b,f,r = support.fit(venue((1.63,0.,-3.8)),*params)
        np.testing.assert_array_equal(b,params[4])
        self.assertTrue(np.all(f[:2]-1.4<=-3.8-support.EMBED+1.e-7))
        self.assertTrue(np.all(f[2:]==0))

    def test_press_box_clearance_and_terrain_solved_together(self):
        params = profile()
        site = venue((1.63,1.59,2.4))
        with patch.object(support,"_ceiling",return_value=np.full(5,4.2)):
            b,f,r = support.fit(site,*params)
            self.assertTrue(.23 <= r < params[6])
            self.assertLessEqual(np.max(b+7*r),4.2)
            self.assertGreaterEqual(b[0]+r,2.4+support.CLEARANCE-1.e-7)
        with patch.object(support,"_ceiling",return_value=np.full(5,1.9)):
            b,f,r = support.fit(site,*params)
            self.assertGreaterEqual(b[0]+r,2.4+support.CLEARANCE-1.e-7)

    def test_foro_sol_trims_flanks_only_and_is_order_independent(self):
        middle = shp.box(0,0,20,10)
        flank = shp.box(-5,0,3,10)
        other = shp.box(0,50,5,55)
        features = [({"source":"Overture"},p) for p in (middle,flank,other)]
        for sequence in (features,features[::-1]):
            site = SimpleNamespace(id=9,parts=lambda kinds: iter(sequence))
            result = [p for _,p in support.outlines(site)]
            self.assertIn(middle,result)
            self.assertIn(other,result)
            self.assertAlmostEqual(result[1].distance(middle),.4)
            self.assertTrue(flank.covers(result[1]))
            site.id = 104
            self.assertEqual(list(support.outlines(site)),sequence)


if __name__=="__main__":
    unittest.main()
