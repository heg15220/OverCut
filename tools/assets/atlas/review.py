"""RF-3D-03/04, RNF-05, SRS §7.2. Render checked on-disk Blender scenes.

blender -b --factory-startup --python-exit-code 1 --python review.py -- 87 --views Grid Sector
"""
import argparse
import bpy
import hashlib
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atlasgeo import STAGE, selection, load

def devices():
    pref = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX","CUDA","HIP","METAL"):
        try:
            pref.compute_device_type = backend
            pref.refresh_devices()
        except (TypeError,RuntimeError):
            continue
        if any(d.type==backend for d in pref.devices):
            for d in pref.devices:
                d.use = d.type == backend
            return "GPU"
    return "CPU"

def render(args):
    out = STAGE/"qa"/"review"
    out.mkdir(exist_ok=True,parents=True)
    for i in selection(args.ids):
        blend = STAGE/"blend"/f"{i:03}.blend"
        report = load(STAGE/f"scene/{i}/checked.json")
        with blend.open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=report["blendSha"]:
                raise ValueError(f"{i} stale verification")
        tasks = {v:out/f"{i:03}-{v}-{args.width}-{args.samples}-{report['blendSha'][:10]}.jpg" for v in args.views}
        todo = [(v,p) for v,p in tasks.items() if not p.exists()]
        if not todo:
            continue
        bpy.ops.wm.open_mainfile(filepath=str(blend),load_ui=False,use_scripts=False)
        scene=bpy.context.scene
        scene.render.engine="CYCLES"
        scene.cycles.device=devices()
        scene.cycles.samples=args.samples
        scene.cycles.use_denoising=True
        scene.cycles.use_adaptive_sampling=False
        scene.cycles.max_bounces=3
        scene.cycles.transparent_max_bounces=48
        scene.render.use_persistent_data=True
        scene.render.resolution_x=args.width
        scene.render.resolution_y=round(args.width*9/16)
        scene.render.resolution_percentage=100
        scene.render.image_settings.file_format="JPEG"
        scene.render.image_settings.quality=94
        for name,path in todo:
            scene.camera=scene.objects[name]
            scene.render.filepath=str(path)
            if bpy.ops.render.render(write_still=True)!={"FINISHED"}:
                raise IOError(path)
            print("REVIEW",i,name,scene.cycles.device,path,flush=True)

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("ids",nargs="*")
    cli.add_argument("--views",nargs="+",default=["Grid","Sector"],choices=["Grid","Sector","Apex","Overview"])
    cli.add_argument("--width",type=int,default=960)
    cli.add_argument("--samples",type=int,default=6)
    render(cli.parse_args(sys.argv[sys.argv.index("--")+1:]))
