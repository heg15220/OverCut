"""Vistas de revisión de un diseño de casco sobre la base de malla (RF-3D-05, RF-3D-06, SRS §6; solo revisión).

Uso (lo lanza tools/assets/helmet_preview.py):
  blender -b --factory-startup --python-exit-code 1 --python preview_helmet.py -- <trabajo.json>

trabajo.json:
  {"livery": "<data/helmet-livery.json>", "names": {ranura: material} (helmet-base.json materials.names),
   "size": 512, "views": {"<vista>": [[x, y, z], distancia, [objetivo x, y, z]]},
   "studio": {...} (helmet-preview.json), "items": [{"blend": "<época>.lod0.blend", "shell", "designId", "texture",
   "finish", "visorTint", "visorStripColour", "out": "<prefijo>"}]}

Abre las bases solo para leer (bpy.data.libraries.load sin enlazar; nunca guarda un .blend) y deja
<prefijo>.<vista>.png. Mismo estudio y luz para todas las vistas; fondo neutro. No toca ningún estado compartido.
"""

import json
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from build_helmet import BaseHelmet, apply_design  # noqa: E402
from common import log, script_args  # noqa: E402


def studio(scene, cfg, size):
    world = bpy.data.worlds.new("preview")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = tuple(cfg["background"]) + (1.0,)
    bg.inputs["Strength"].default_value = cfg["backgroundStrength"]
    scene.world = world
    for light in cfg["lights"]:
        ob = bpy.data.objects.new(light["name"], bpy.data.lights.new(light["name"], "AREA"))
        ob.data.energy = light["energy"]
        ob.data.size = light["size"]
        ob.location = Vector(light["at"])
        ob.rotation_euler = (-ob.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(ob)
    cam = bpy.data.objects.new("preview_cam", bpy.data.cameras.new("preview_cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = cfg["lensMm"]
    scene.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = cfg["samples"]
    scene.render.film_transparent = False
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"
    return cam


def main():
    job = json.loads(open(script_args()[0], encoding="utf-8").read())
    livery = json.loads(open(job["livery"], encoding="utf-8").read())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cam = studio(scene, job["studio"], job["size"])
    items = sorted(job["items"], key=lambda it: (it["blend"], it["designId"]))
    current, helmet = None, None
    for item in items:
        if item["blend"] != current:
            if helmet is not None:
                helmet.unload()
            helmet = BaseHelmet(scene, item["blend"], job["names"])
            current = item["blend"]
        apply_design(helmet, item, livery)
        os.makedirs(os.path.dirname(item["out"]), exist_ok=True)
        for name, (view, distance, target) in job["views"].items():
            target = Vector(target)
            cam.location = target + Vector(view).normalized() * distance
            cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = f"{item['out']}.{name}.png"
            bpy.ops.render.render(write_still=True)
        log("vista", item["designId"], item["shell"])
    if helmet is not None:
        helmet.unload()


if __name__ == "__main__":
    main()
