"""RF-3D-04 SRS §7.2. Contact sheet of trackside views from the saved master.

blender -b --factory-startup --python trackside/preview.py -- 154 --out sheet.jpg [--at 120 860] [--width 640]
"""
import argparse, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import bpy
from mathutils import Vector
from atlasgeo import STAGE, Venue, np, cv
from review import devices
from trackside.corridor import curvature, corners


def main(a):
    site = Venue(a.id, with_returns=False)
    bpy.ops.wm.open_mainfile(filepath=str(STAGE/f"blend/{a.id:03}.blend"), load_ui=False, use_scripts=False)
    sc = bpy.context.scene
    f = site.ribbons
    L = f[-1, 9]
    def at(s, d=0., h=0.):
        s = s % L
        v = [np.interp(s, f[:, 9], f[:, c]) for c in range(5)]
        return Vector((v[0]+v[3]*d, -(v[1]+v[4]*d), v[2]+h))
    even, k = curvature(f, site.site["closed"])
    turns = sorted((c for c in corners(even, k, site.site["closed"])), key=lambda c: -abs(c["angle"]))
    shots = [("grid", at(-26, 1.2, 3.2), at(30, 0, 1.4), 30)]
    if a.eye:
        e, g = a.eye, a.aim
        shots = [("view", Vector((e[0], -e[1], e[2])), Vector((g[0], -g[1], g[2])), a.lens)]
    elif a.at:
        shots = [(f"{s:.0f}", at(s-18, a.side, a.high), at(s+26, 0, 1.2), a.lens) for s in a.at]
    else:
        picks = sorted(turns[:a.count], key=lambda c: c["apex"])
        for c in picks:
            s, side = c["apex"], c["side"]
            shots.append((f"T{s:.0f}", at(s-34, side*2.5, 2.6), at(s+4, -side*3, 1.), 28))
            shots.append((f"X{s:.0f}", at(s-46, -side*2, 9.5), at(s+6, 0, 0.), 30))
    sc.render.engine = "CYCLES"
    sc.cycles.device = devices()
    sc.cycles.samples = a.samples
    sc.cycles.use_denoising = True
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.max_bounces = 3
    sc.cycles.transparent_max_bounces = 32
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = a.width, round(a.width*9/16)
    sc.render.image_settings.file_format = "JPEG"
    cam = bpy.data.objects.new("probe", bpy.data.cameras.new("probe"))
    cam.data.clip_start, cam.data.clip_end = .2, 9000
    sc.collection.objects.link(cam)
    sc.camera = cam
    ims = []
    tmp = Path(tempfile.mkdtemp())
    for name, eye, aim, lens in shots:
        cam.location = eye
        cam.rotation_euler = (aim-eye).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        sc.render.filepath = str(tmp/(name+".jpg"))
        bpy.ops.render.render(write_still=True)
        im = cv.imread(sc.render.filepath)
        cv.putText(im, f"{a.id} {name}", (8, 22), 0, .6, (0, 255, 255), 2)
        ims.append(im)
    cols = a.cols
    while len(ims) % cols:
        ims.append(np.zeros_like(ims[0]))
    cv.imwrite(a.out, np.vstack([np.hstack(ims[i:i+cols]) for i in range(0, len(ims), cols)]), [cv.IMWRITE_JPEG_QUALITY, 88])
    print("SHEET", a.out, len(shots))


p = argparse.ArgumentParser()
p.add_argument("id", type=int)
p.add_argument("--out", required=True)
p.add_argument("--at", type=float, nargs="*")
p.add_argument("--eye", type=float, nargs=3)
p.add_argument("--aim", type=float, nargs=3)
p.add_argument("--side", type=float, default=0)
p.add_argument("--high", type=float, default=1.6)
p.add_argument("--lens", type=float, default=26)
p.add_argument("--count", type=int, default=4)
p.add_argument("--cols", type=int, default=3)
p.add_argument("--width", type=int, default=640)
p.add_argument("--samples", type=int, default=8)
main(p.parse_args(sys.argv[sys.argv.index("--")+1:]))
