"""SRS §7.2 RF-3D-02/03 RNF-05/07. Local checks, no downloads or staging."""
from pathlib import Path
import copy
import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import np
from venues import adelaide


def site():
    return SimpleNamespace(id=6, x=0, z=0, size=48., lon=0., lat=0.,
                           origin=np.zeros(2), uv=lambda xy: np.asarray(xy)/48,
                           local=lambda ll: np.radians(ll)*[6378137,-6378137])


def marker(x, z, **tags):
    return dict(kind="tree", points=[[x,z]], **tags)


class AdelaideTest(unittest.TestCase):
    def test_extract_meter_height_without_identifiers_and_reject_conflicts(self):
        csv = (b'Geometry,Height (Inspection),Common Name (Inspection),Asset ID\r\n'
               b'POINT (9 -19),5,Date Palm,donotcopy\r\n'
               b'POINT (9 -19),5,Date Palm,duplicated\r\n'
               b'POINT (8 -11),13,Oak,conflict\r\n'
               b'POINT (8 -11),11,Oak,conflict\r\n'
               b'POINT (43 -15),,Oak,missing\r\n'
               b'POINT (44 -16),1,Oak,small\r\n'
               b'POINT (14 -16),999,Oak,high\r\n'
               b'POINT (49 -28),9,Oak,outside\r\n')
        self.assertEqual(adelaide.records(site(),csv), [[9.,19.,5.,1]])
        with self.assertRaises(ValueError):
            adelaide.prepare(site(),csv)

    def test_transfer_one_to_one_keep_positions_and_explicit_heights(self):
        items = [marker(10,10),marker(23,23,height=15),dict(kind="wood",points=[])]
        before = copy.deepcopy(items)
        records = np.array([[11,10,7,1],[13,10,11,0],[22,22,9,0]])
        out = adelaide.merge(site(),items,records,None)
        self.assertEqual(out,[marker(10,10,height=7,inspection=True,sub="palm"),*items[1:]])
        self.assertEqual(items,before)

    def test_reject_ambiguous_pairs_in_both_directions(self):
        items = [marker(10,10),marker(13,10),marker(21,11)]
        records = np.array([[11.4,10,9,0],[20,11,12,0],[22.5,11,11,0]])
        self.assertEqual(adelaide.merge(site(),items,records,None),items)

    def test_extra_trunk_needs_crown_evidence_and_no_close_vector(self):
        items = [marker(10,10)]
        chm = np.full((48,48),-9999,dtype="f4")
        chm[20,21] = 4
        chm[10,15] = 4
        records = np.array([[15,10,7,0],[20,20,11,0],[36,36,14,0]])
        self.assertEqual(adelaide.merge(site(),items,records,None),items)
        out = adelaide.merge(site(),items,records,chm)
        self.assertEqual(out,items+[marker(20,20,height=11,inspection=True,source=adelaide.SOURCE)])
        self.assertEqual(adelaide.merge(site(),out,records,chm),out)

    def test_no_existing_tree_layer_and_unknown_pixels(self):
        chm = np.zeros((48,48),dtype="f4")
        chm[20,20] = 3
        records = np.array([[20,20,11,0],[38,38,14,1]])
        self.assertEqual(adelaide.merge(site(),[],records,chm),[
            marker(20,20,height=11,inspection=True,source=adelaide.SOURCE)])

    def test_validate_integrity_and_never_read_for_other_tracks(self):
        items = [marker(20,20)]
        self.assertIs(adelaide.annotate(SimpleNamespace(id=8),items),items)
        with patch.object(adelaide,"SHA",adelaide.hashlib.sha256(b"x").hexdigest()), \
             patch.object(adelaide,"records",return_value=[[10.,10.,7.,0]]):
            data = adelaide.prepare(site(),b"x")
            with patch.object(adelaide,"load",return_value=data):
                np.testing.assert_array_equal(adelaide.observations(site(),None),data["trees"])
                data["trees"][0][2] = 15
                with self.assertRaises(ValueError):
                    adelaide.observations(site(),None)
                data["sha256"] = adelaide.digest(data["trees"])
                data["origin"] = [5.,0.]
                with self.assertRaises(ValueError):
                    adelaide.observations(site(),None)

    @unittest.skipUnless(os.environ.get("ATLAS_CHECK_ADELAIDE")=="1","Requires Adelaide Atlas inputs")
    def test_survey_respects_sources_and_street_clearance(self):
        import survey
        import shapely as shp
        s = adelaide.Venue(6)
        s.verify()
        features = s.context["features"]
        before = copy.deepcopy(features)
        tagged = adelaide.annotate(s,features)
        observed = {tuple(f["points"][0]):f["height"] for f in tagged if f.get("inspection")}
        trees = survey.crowns(s,s.raster(2048))
        inspected = [t for t in trees if t[7]=="inspection"]
        self.assertTrue(inspected)
        self.assertEqual(len(inspected),len({tuple(t[:2]) for t in inspected}))
        for t in inspected:
            self.assertFalse(t[8] or t[9])
            self.assertEqual(observed[tuple(t[:2])],t[3])
        distance = shp.distance(shp.points([t[:2] for t in inspected]),s.track)
        self.assertGreater(float(distance.min()),s.width/2+4)
        self.assertEqual(features,before)


if __name__ == "__main__":
    unittest.main()
