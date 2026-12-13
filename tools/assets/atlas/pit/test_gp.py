"""RF-SIM-12 RF-3D-02/03 RNF-05/07 §7.2. GP pit routes around the timing line."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlasgeo import CACHE, STAGE, LineString, Venue, np
from pit.collect import FRONTAGES, TRACK_WAYS, select
from pit.pack import compact
from pit.registry import Road, WAYS, length, normal, register


class GrandPrixPits(unittest.TestCase):
    def test_routes(self):
        self.assertEqual(set(FRONTAGES), set(range(153,158)))
        for i, (_, limits, _) in FRONTAGES.items():
            with self.subTest(id=i):
                row = WAYS[str(i)]
                ids = [1552567031] if i == 153 else TRACK_WAYS[i][1]
                self.assertEqual(row["sources"], [f"way/{k}" for k in ids])
                self.assertEqual(row["frontageM"], limits)
                self.assertTrue(limits[0] < 0 < limits[1])
                self.assertTrue(LineString(row["points"]).is_simple)

    @unittest.skipUnless((STAGE/"scene/153/frames.json").exists(), "requires GP frames")
    def test_service_clearance(self):
        for i in FRONTAGES:
            with self.subTest(id=i):
                site = Venue(i,False)
                row = register(site)
                side = -1 if i in (154,155) else 1
                self.assertEqual((row["kind"],row["side"]), ("survey",side))
                self.assertEqual(compact(row),compact(register(site)))
                pts = np.array(row["points"])
                d = length(pts)
                road = Road(site)
                lap,lat = road.project(pts)
                self.assertEqual(np.count_nonzero(np.diff(lap) < -road.total/2),1)
                np.testing.assert_allclose(lat[[0,-1]]*side, road.half-1.3, atol=.04)
                curvature = np.linalg.norm(np.gradient(normal(pts),d,axis=0),axis=1)
                self.assertLess(float(curvature.max()),.10)
                # The entire service row needs a full-width deck and room
                # for a pit wall, even next to Baku's parallel sections.
                a,b = row["boxStartM"],row["boxEndM"]
                front = LineString(pts[(d>=a)&(d<=b)])
                self.assertGreater(front.distance(site.track),road.half+3.75+1.5)
                for _,area in site.parts(("building","canopy","grandstand")):
                    self.assertGreater(front.distance(area),3.75+1.)

    @unittest.skipUnless((STAGE/"scene/153/frames.json").exists() and
                         (CACHE/"atlas/osm/madring-pit.json").exists() and
                         (CACHE/"atlas/tracks/geojson/lusail.geojson").exists(),
                         "requires the OSM and OpenTrackData snapshots")
    def test_rebuild_from_source(self):
        for i in FRONTAGES:
            with self.subTest(id=i):
                self.assertEqual(select(Venue(i,False)),WAYS[str(i)])


if __name__ == "__main__":
    unittest.main()
