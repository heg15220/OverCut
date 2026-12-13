"""RF-3D-02/04, RNF-02/03/05, SRS §7.2. Facade materials and dimensions."""
import unittest
from types import SimpleNamespace
from atlasgeo import np, shp
import frontage


class FacadeTest(unittest.TestCase):
    def test_sheets_and_gutters(self):
        glass = frontage.facade_sheet()
        self.assertEqual(glass.shape, (1024, 1024, 3))
        self.assertTrue(np.array_equal(glass, frontage.facade_sheet()))
        for i in range(4):
            strip = glass[256*i:256*i+256]
            self.assertGreater(strip.std(), 24.)
        doors = frontage.garage_sheet()
        self.assertEqual(doors.shape, (256, 2048, 3))
        self.assertGreater(doors[220, 256].mean(), doors[220, 768].mean()+40.)

    def test_selected_course_does_not_bleed_into_another_floor(self):
        faces = []
        batch = SimpleNamespace(face=lambda *args: faces.append(args))
        a, b = np.array([4., 1.]), np.array([16., 1.])
        frontage.glazing(batch, a, b, 0, 40, 10, 2, "#fefefe", 474)
        self.assertEqual(len(faces), 10)
        for i, (x, y, low, high, tint, uv) in enumerate(faces):
            self.assertEqual((low,high,tint), (4*i,4*(i+1),"#fefefe"))
            self.assertTrue(all(.5<v<.75 for u,v in uv))
            self.assertEqual(uv[-1][0]-uv[0][0], 7/8)

    def test_courtyard_and_dark_vegetation_are_excluded(self):
        book = object.__new__(frontage.Frontages)
        book.site = SimpleNamespace(uv=lambda xz:(xz+.5)/40)
        book.counts = {"roofSamples":0}
        book.photo = np.full((40,40,3),[84,126,180],dtype=np.uint8)
        book.photo[10:30,10:30] = [230,234,242]
        shape = shp.box(0,0,39,39).difference(shp.box(10,10,29,29))
        self.assertEqual(book.roof_tone(shape).tolist(), [180,126,84])
        book.photo[:] = [60,131,56]
        self.assertIsNone(book.roof_tone(shape))
        self.assertEqual(book.counts["roofSamples"],1)


if __name__=="__main__":
    unittest.main()
