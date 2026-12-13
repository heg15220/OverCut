"""SRS §7.2 RF-3D-02/03 RNF-05/07. Offline tests for Vicmap Tree Urban."""
from pathlib import Path
import copy
import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from atlasgeo import np
from venues import sandown


def scene():
    return SimpleNamespace(id=40,x=0,z=0,size=48.,lon=0.,lat=0.,origin=np.zeros(2),
                           local=np.asarray,uv=lambda p: np.asarray(p)/48)


def detection(x,z,h,r):
    a = dict(height_m=h,canopy_radius_m=r)
    for key,source in (("source",sandown.PHOTO),("height",sandown.HEIGHT)):
        a.update({key+"_"+k:v for k,v in zip(("md_id","begin_date","end_date"),source)})
    return dict(attributes=a,geometry=dict(x=x,y=z))


def marker(x,z,**kw):
    return dict(kind="tree",points=[[x,z]],**kw)


class SandownTest(unittest.TestCase):
    def test_bounds_attributes_and_conflicting_observations(self):
        points = [detection(10,12,16,6.2),detection(10,12,16,6.2),
                  detection(20,21,5,1.5),detection(20,21,6,1.8),
                  detection(32,37,2,1.6),detection(5,6,7,0),
                  detection(15,27,64,7),detection(54,4,10,5)]
        self.assertEqual(sandown.records(scene(),points),[[10.,12.,16,6.2]])
        points[0]["attributes"]["source_end_date"] = "1960-11-02"
        with self.assertRaises(ValueError):
            sandown.records(scene(),points)

    def test_nearest_pair_and_no_replacement_of_explicit_heights(self):
        items = [marker(10,10),marker(23,23,height=15)]
        untouched = copy.deepcopy(items)
        records = np.array([[11,10,7,4.1],[13,10,11,3.8],[22,22,9,3.1]])
        out = sandown.merge(scene(),items,records,None)
        self.assertEqual(out,[marker(10,10,height=7,canopyDiameterM=8.2,vicmap=True),items[1]])
        self.assertEqual(items,untouched)

    def test_ambiguous_pairs_in_either_direction(self):
        items = [marker(10,10),marker(13,10),marker(21,11)]
        rows = np.array([[11.4,10,9,2],[20,11,12,3],[22.5,11,11,3]])
        self.assertEqual(sandown.merge(scene(),items,rows,None),items)

    def test_corroboration_required_for_new_points(self):
        items = [marker(10,10)]
        chm = np.full((48,48),-9999,dtype="f4")
        chm[20,21] = 4
        chm[10,15] = 4
        records = np.array([[15,10,7,2],[20,20,11,3],[36,36,14,4]])
        self.assertEqual(sandown.merge(scene(),items,records,None),items)
        out = sandown.merge(scene(),items,records,chm)
        self.assertEqual(out,items+[marker(20,20,height=11,canopyDiameterM=6,
                                          vicmap=True,source=sandown.SOURCE)])
        self.assertEqual(sandown.merge(scene(),out,records,chm),out)
        self.assertEqual(len(sandown.merge(scene(),[],records,chm)),2)

    def test_verify_source_and_exclude_sites_without_coverage(self):
        data = [marker(12,21)]
        for site in [41,105]:
            self.assertIs(sandown.annotate(SimpleNamespace(id=site),data),data)
        with patch.object(sandown,"INPUT_SHA",sandown.digest([])), \
             patch.object(sandown,"read_pages",return_value=([detection(11,10,7,3)],[])):
            payload = sandown.prepare(scene())
            payload.update(photo=list(payload["photo"]),heights=list(payload["heights"]))
            with patch.object(sandown,"load",return_value=payload):
                np.testing.assert_array_equal(sandown.observations(scene(),None),[[11,10,7,3]])
                payload["trees"][0][2] = 18
                with self.assertRaises(ValueError):
                    sandown.observations(scene(),None)
                payload["sha256"] = sandown.digest(payload["trees"])
                payload["x"] = -3
                with self.assertRaises(ValueError):
                    sandown.observations(scene(),None)

    @unittest.skipUnless(os.environ.get("ATLAS_CHECK_SANDOWN")=="1","Requires Sandown Atlas inputs")
    def test_survey_sources_and_clearance_in_memory(self):
        import survey
        import shapely as shp
        site = sandown.Venue(40)
        site.verify()
        before = copy.deepcopy(site.context["features"])
        items = sandown.annotate(site,site.context["features"])
        observed = {tuple(f["points"][0]):f for f in items if f.get("vicmap")}
        trees = survey.crowns(site,site.raster(2048))
        actual = [t for t in trees if t[7]=="vicmap"]
        self.assertTrue(actual)
        self.assertEqual(len(actual),len({tuple(t[:2]) for t in actual}))
        for t in actual:
            tag = observed[tuple(t[:2])]
            self.assertEqual(tag["height"],t[3])
            self.assertLessEqual(t[4],max(2.2,tag["canopyDiameterM"])+.01)
            self.assertFalse(t[8] or t[9])
        dist = shp.distance(shp.points([t[:2] for t in actual]),site.track)
        self.assertGreater(dist.min(),site.width/2+4)
        self.assertEqual(site.context["features"],before)


if __name__=="__main__":
    unittest.main()
