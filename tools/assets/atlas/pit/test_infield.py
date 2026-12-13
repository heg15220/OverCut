"""RF-SIM-12 RF-3D-02/03/04 RNF-03/05 §7.2. Run against compiled Blender masters."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import STAGE, Venue, np, load, shp
from pit.infield import SITES, poles
from pit.registry import register
from pit.photo_extra import CONTROL


class InfieldTest(unittest.TestCase):
    def test_infield_and_clearance(self):
        self.assertEqual(len(SITES),32)
        for key in SITES:
            with self.subTest(id=key):
                i=int(key)
                folder=STAGE/"scene"/key
                data=load(folder/"blender.json")
                stats=data["stats"]
                info=stats["infield"]
                self.assertEqual(stats["pit"]["kind"],"survey" if i in CONTROL else "apron")
                self.assertGreater(info["triangles"],0)
                self.assertLess(info["triangles"],25000)
                s=Venue(i)
                pit=shp.LineString(load(folder/"pit.json")["points"])
                if s.site["kind"]!="oval":
                    self.assertIn("temporaryPlatform",info)
                if s.site["surface"]=="dirt" and i not in (74,101):
                    self.assertEqual(len(info["surfaceRGB"]),3)
                else:
                    self.assertIsNone(info["surfaceRGB"])
                candidates=[[*np.round(p,2),round(h,2)] for p,h in poles(s)]
                for post in info["lightSupports"]:
                    self.assertIn(post,candidates)
                parts=[m for m in data["meshes"] if m["name"].startswith("atlas-infield-")]
                self.assertEqual(sum(m["triangles"] for m in parts),info["triangles"])
                for mesh in parts:
                    v=np.fromfile(folder/(mesh["name"]+".position"),"<f4").reshape(-1,3)
                    self.assertTrue(np.all(np.isfinite(v)))
                    idx=np.fromfile(folder/(mesh["name"]+".index"),"<u4").reshape(-1,3)
                    a,b,c=v[idx].transpose((1,0,2))
                    self.assertGreater(float(np.min(np.linalg.norm(np.cross(a-b,a-c),axis=1))),1e-7)
                    foot=shp.MultiPoint(v[:,[0,2]])
                    self.assertGreater(foot.distance(s.track),s.width/2+.24)
                    self.assertGreater(foot.distance(pit),3.3)

    def test_tsukuba_car_loop(self):
        site=Venue(73,False)
        pit=register(site)
        self.assertEqual(pit["side"],1)
        self.assertEqual(set(pit["sources"]),{"way/1577050070","way/110390473"})
        self.assertEqual(site.site["revision"],pit["revision"])
        # Independent control points on the two original ways. A best-length
        # ring through pit entry used to reverse the two decks.
        track=shp.Point(-167.91,168.38)
        boxes=shp.Point(-155.10,171.31)
        drive=shp.LineString(pit["points"])
        self.assertLess(site.track.distance(track),.2)
        self.assertGreater(site.track.distance(boxes),12)
        self.assertLess(drive.distance(boxes),2.1)
        self.assertGreater(drive.distance(track),10)
        self.assertTrue(site.track.is_simple)


if __name__=="__main__":
    unittest.main()
