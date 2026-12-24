"""RF-3D-01/03 RNF-03/04/05, SRS §7.2. KTX2 base levels for BCn on D3D11."""
import json
from pathlib import Path
import struct
import tempfile
import unittest

from release_data import check_compressed_images, check_sign_rows


class SignRowsTest(unittest.TestCase):
    def test_texture_origin_is_at_the_top_of_the_sheet(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"panel.uv"
            for bottom, top in ((.49,.01), (.99,.51)):
                path.write_bytes(struct.pack("<8f",1,bottom,1,top,0,top,0,bottom))
                check_sign_rows(path,4)
                path.write_bytes(struct.pack("<8f",1,1-bottom,1,1-top,0,1-top,0,1-bottom))
                with self.assertRaisesRegex(ValueError,"inverted"):
                    check_sign_rows(path,4)


class CompressedImagesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.file = Path(folder.name)/"test.glb"

    def write(self, width, height):
        header = bytearray(80)
        header[:12] = bytes.fromhex("ab4b5458203230bb0d0a1a0a")
        struct.pack_into("<II",header,20,width,height)
        doc = {"bufferViews":[{"buffer":0, "byteLength":80}],
               "images":[{"name":"panel","mimeType":"image/ktx2","bufferView":0}]}
        meta = json.dumps(doc).encode()
        meta += b" "*(-len(meta)%4)
        blob = struct.pack("<I4s",len(meta),b"JSON")+meta+struct.pack("<I4s",80,b"BIN\0")+header
        self.file.write_bytes(struct.pack("<4sII",b"glTF",2,12+len(blob))+blob)

    def test_partial_blocks_fail_even_for_a_hidden_sign(self):
        for w,h in ((2048,226),(2050,228),(0,4),(1,1)):
            with self.subTest(w=w,h=h):
                self.write(w,h)
                with self.assertRaisesRegex(ValueError,"invalid block dimensions"):
                    check_compressed_images(self.file,1)

    def test_whole_blocks_do_not_need_powers_of_two(self):
        self.write(2048,228)
        check_compressed_images(self.file,1)
        with self.assertRaisesRegex(ValueError,"missing texture"):
            check_compressed_images(self.file,2)

    def test_truncated_images_rejected(self):
        self.write(2048,228)
        self.file.write_bytes(self.file.read_bytes()[:-1])
        with self.assertRaisesRegex(ValueError,"invalid GLB body"):
            check_compressed_images(self.file,1)


if __name__=="__main__":
    unittest.main()
