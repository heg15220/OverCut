"""Renders de revisión de la base de los cascos (RF-3D-05, RF-3D-06; solo revisión, nada va al juego).

Uso:
  blender -b --python review_helmet_base.py -- <trabajos.json>

trabajos.json: {"size": 512, "items": [
  {"kind": "base", "blend": "<época>.<lod>.blend", "texture": "<png de librea>"|null, "finish": "gloss",
   "visorTint": "clear", "visorStrip": "#RRGGBB"|null, "out": "<prefijo>",
   "hide": ["visor", ...] (opcional), "views": {"<vista>": [[x, y, z], distancia, [objetivo]]} (opcional)},
  {"kind": "glb", "glb": "<glb sin comprimir>", "out": "<prefijo>"},
  {"kind": "source", "glb": "<glb de origen>", "fit": {"scale", "originSource"}, "out": "<prefijo>"}]}

Deja <prefijo>.<vista>.png con las vistas de build_helmet.py (front34, side, rear34, front) en el mismo estudio
(EEVEE, luz de estudio) para comparar la carcasa primitiva, la base nueva y el modelo de origen.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args  # noqa: E402

VIEWS = {
    "front34": Vector((-0.5, 0.84, 0.2)),
    "side": Vector((-1.0, 0.0, 0.05)),
    "rear34": Vector((0.55, -0.75, 0.35)),
    "front": Vector((0.0, 1.0, 0.08)),
}
DISTANCE = 1.15


def hex_rgba(value, alpha=1.0):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(int(value[1:3], 16)), lin(int(value[3:5], 16)), lin(int(value[5:7], 16)), alpha)


def setup_studio(scene, size):
    world = bpy.data.worlds.new("studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.42, 0.44, 0.48, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
    scene.world = world
    for name, energy, at in (("key", 60, (-0.9, 1.0, 1.1)), ("rim", 40, (0.9, -1.0, 0.8)), ("fill", 20, (1.2, 0.8, 0.2)),
                             ("back", 25, (-1.0, -1.0, 0.4))):
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
        light.data.energy = energy
        light.data.size = 2.5
        light.location = Vector(at)
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(light)
    cam = bpy.data.objects.new("review_cam", bpy.data.cameras.new("review_cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = 85
    scene.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.film_transparent = False
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"


DETAIL_VIEWS = {
    "side": [[-1.0, 0.0, 0.05], 0.75, [0.0, 0.0, 0.0]],
    "right": [[1.0, 0.0, 0.05], 0.75, [0.0, 0.0, 0.0]],
    "rear": [[0.0, -1.0, 0.25], 0.75, [0.0, 0.0, 0.0]],
    "top": [[0.0, 0.001, 1.0], 0.75, [0.0, 0.0, 0.0]],
    "under": [[0.25, 0.3, -1.0], 0.75, [0.0, 0.0, 0.0]],
}


def render_views(scene, prefix, views=None):
    if views:
        for name, (view, distance, target) in views.items():
            target = Vector(target)
            scene.camera.location = target + Vector(view).normalized() * distance
            scene.camera.rotation_euler = (target - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = f"{prefix}.{name}.png"
            bpy.ops.render.render(write_still=True)
        return
    target = Vector((0, 0.0, -0.01))
    for name, view in VIEWS.items():
        scene.camera.location = target + view.normalized() * DISTANCE
        scene.camera.rotation_euler = (target - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{prefix}.{name}.png"
        bpy.ops.render.render(write_still=True)


def clear_items(coll):
    for ob in list(coll.objects):
        bpy.data.objects.remove(ob)


def load_base(item, coll, livery):
    with bpy.data.libraries.load(item["blend"], link=False) as (src, dst):
        dst.collections = ["helmet"]
    loaded = dst.collections[0]
    for ob in loaded.all_objects:
        coll.objects.link(ob)
    mats = {m.get("overcutSlot"): m for ob in loaded.all_objects if ob.type == "MESH" for m in ob.data.materials if m}
    if item.get("texture"):
        tex = mats["helmet_livery"].node_tree.nodes["livery"]
        tex.image = bpy.data.images.load(item["texture"], check_existing=True)
        finish = livery["finishes"][item.get("finish") or "gloss"]
        bsdf = mats["helmet_livery"].node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = finish["roughness"]
        bsdf.inputs["Metallic"].default_value = finish["metallic"]
        bsdf.inputs["Coat Weight"].default_value = finish["clearcoat"]
    if "helmet_visor" not in mats:
        return loaded
    tint = livery["visorTints"][item.get("visorTint") or "clear"]
    vb = mats["helmet_visor"].node_tree.nodes["Principled BSDF"]
    vb.inputs["Base Color"].default_value = hex_rgba(tint["color"])
    vb.inputs["Alpha"].default_value = tint["alpha"]
    strip = [ob for ob in coll.objects if ob.name.startswith("visor_strip")]
    for ob in strip:
        ob.hide_render = not item.get("visorStrip")
    if item.get("visorStrip") and "helmet_visor_strip" in mats:
        mats["helmet_visor_strip"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_rgba(item["visorStrip"])
    return loaded


def main():
    jobs = json.loads(open(script_args()[0], encoding="utf-8").read())
    livery = json.loads(open(jobs["livery"], encoding="utf-8").read())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_studio(scene, jobs.get("size", 512))
    coll = bpy.data.collections.new("review")
    scene.collection.children.link(coll)
    for item in jobs["items"]:
        clear_items(coll)
        for c in list(bpy.data.collections):
            if c is not coll:
                bpy.data.collections.remove(c)
        if item["kind"] == "base":
            load_base(item, coll, livery)
        else:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=item["glb"])
            new = [ob for ob in bpy.data.objects if ob not in before]
            for ob in new:
                for c in list(ob.users_collection):
                    c.objects.unlink(ob)
                coll.objects.link(ob)
            if item["kind"] == "source":
                fit = item["fit"]
                s = fit["scale"]
                m = Matrix.Diagonal((s, s, s, 1.0)) @ Matrix.Translation([-c for c in fit["originSource"]])
                for ob in new:
                    if ob.parent is None:
                        ob.matrix_world = m @ ob.matrix_world
        if item.get("export"):
            # GLB de prueba (peso tras Meshopt + KTX2, RNF-03): mismo exportador que build_helmet.py.
            bpy.ops.object.select_all(action="DESELECT")
            for ob in coll.objects:
                ob.select_set(not ob.hide_render)
            bpy.ops.export_scene.gltf(filepath=item["export"], export_format="GLB", use_selection=True, export_yup=True,
                                      export_apply=True, export_texcoords=True, export_normals=True,
                                      export_materials="EXPORT", export_image_format="AUTO", export_cameras=False,
                                      export_lights=False, export_extras=True)
        for ob in coll.objects:
            if ob.name.split(".")[0] in item.get("hide", []):
                ob.hide_render = True
        if not item.get("out"):
            continue
        os.makedirs(os.path.dirname(item["out"]), exist_ok=True)
        views = DETAIL_VIEWS if item.get("views") == "detail" else item.get("views")
        render_views(scene, item["out"], views)
        log("revisión", item["out"])


if __name__ == "__main__":
    main()
