"""Cascos por diseño y época en GLB (ADR-001, RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07, SRS §6).

Uso (lo lanza build_assets.py helmets):
  blender -b --python build_helmet.py -- <trabajos.json>

trabajos.json:
  {"shells": "<data/helmet-shells.json>", "livery": "<data/helmet-livery.json>",
   "items": [{"designId", "shell", "texture": "<png 1024>", "finish", "visorTint", "visorStrip": "#RRGGBB"|null,
              "out": {"lod0": "<glb>", "lod1": "<glb>"}, "thumb": "<png>"|null}],
   "thumbSize": 384, "report": "<json de salida>"}

Construye la carcasa de cada época una vez por LOD (blender/helmet_geometry.py) y, por diseño, cambia la textura
de la librea y los materiales y exporta. Geometría propia: ningún modelo de terceros. Sin compresión: la aplica
gltf-transform después (Meshopt + KTX2). El GLB sale con -Z adelante e Y arriba y origen en el centro de la cabeza,
que es donde va el `head_socket` del cuerpo (build_driver.py).
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args  # noqa: E402
from helmet_geometry import Shell, build_helmet  # noqa: E402


def hex_rgba(value, alpha=1.0):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(int(value[1:3], 16)), lin(int(value[3:5], 16)), lin(int(value[5:7], 16)), alpha)


def principled(name, colour=None, roughness=0.5, metallic=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat["overcutSlot"] = name   # extras distintos: gltf-transform no funde materiales iguales
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    if colour:
        bsdf.inputs["Base Color"].default_value = hex_rgba(colour)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def make_materials(livery):
    parts = livery["parts"]
    mats = {
        "livery": principled("helmet_livery", "#FFFFFF", 0.2),
        "visor": principled("helmet_visor", "#20242A", 0.05, 0.0, 0.8),
        "visor_strip": principled("helmet_visor_strip", parts["visorStripDefault"], 0.35),
        "trim": principled("helmet_trim", parts["trim"], 0.55),
        "interior": principled("helmet_interior", parts["interior"], 0.9),
    }
    tree = mats["livery"].node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.name = "livery"
    tex.interpolation = "Linear"
    tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
    return mats


def apply_design(mats, item, livery):
    bsdf = mats["livery"].node_tree.nodes["Principled BSDF"]
    tex = mats["livery"].node_tree.nodes["livery"]
    old = tex.image
    image = bpy.data.images.load(item["texture"])
    image.name = item["designId"]
    tex.image = image
    if old is not None:
        bpy.data.images.remove(old)
    finish = livery["finishes"][item.get("finish") or "gloss"]
    bsdf.inputs["Roughness"].default_value = finish["roughness"]
    bsdf.inputs["Metallic"].default_value = finish["metallic"]
    bsdf.inputs["Coat Weight"].default_value = finish["clearcoat"]
    bsdf.inputs["Coat Roughness"].default_value = 0.05
    links = mats["livery"].node_tree.links
    for link in list(bsdf.inputs["Emission Color"].links):
        links.remove(link)
    if finish["emission"] > 0:
        links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = finish["emission"]
    tint = livery["visorTints"][item.get("visorTint") or "clear"]
    vb = mats["visor"].node_tree.nodes["Principled BSDF"]
    vb.inputs["Base Color"].default_value = hex_rgba(tint["color"])
    vb.inputs["Alpha"].default_value = tint["alpha"]
    vb.inputs["Roughness"].default_value = tint["roughness"]
    vb.inputs["Metallic"].default_value = tint["metallic"]
    strip = item.get("visorStripColour")
    if strip:
        mats["visor_strip"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_rgba(strip)


def export(root, path):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [root] + list(root.children_recursive):
        if not ob.hide_get():
            ob.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=True, export_texcoords=True, export_normals=True,
                              export_materials="EXPORT", export_image_format="AUTO", export_cameras=False,
                              export_lights=False, export_extras=True)


def triangles(root):
    total = 0
    for ob in [root] + list(root.children_recursive):
        if ob.type == "MESH" and not ob.hide_get():
            total += sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return total


# Vistas: la miniatura es la de tres cuartos delantera por el costado izquierdo del piloto (donde el nombre se
# lee de izquierda a derecha); las demás solo para revisión (--review en build_assets.py helmets).
VIEWS = {
    "front34": Vector((-0.5, 0.84, 0.2)),
    "side": Vector((-1.0, 0.0, 0.05)),
    "rear34": Vector((0.55, -0.75, 0.35)),
    "front": Vector((0.0, 1.0, 0.08)),
}


THUMB_DISTANCE = 1.0   # la miniatura llena el cuadro; las vistas de revisión (1,3 m) dejan margen


def aim_camera(cam, view, distance=1.3):
    target = Vector((0, 0.0, -0.01))
    cam.location = target + view.normalized() * distance
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def setup_thumbnail_scene(scene, size):
    world = bpy.data.worlds.new("studio")
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    sky = nodes.new("ShaderNodeTexGradient")
    coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0, -math.pi / 2, 0)
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.18, 0.19, 0.22, 1)
    ramp.color_ramp.elements[1].color = (0.85, 0.88, 0.95, 1)
    links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], sky.inputs["Vector"])
    links.new(sky.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], nodes["Background"].inputs["Color"])
    nodes["Background"].inputs["Strength"].default_value = 0.8
    scene.world = world
    for name, energy, at in (("key", 60, (-0.9, 1.0, 1.1)), ("rim", 40, (0.9, -1.0, 0.8)), ("fill", 20, (1.2, 0.8, 0.2))):
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
        light.data.energy = energy
        light.data.size = 2.5
        light.location = Vector(at)
        light.rotation_euler = (-light.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(light)
    cam = bpy.data.objects.new("thumb_cam", bpy.data.cameras.new("thumb_cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = 85
    aim_camera(cam, VIEWS["front34"], THUMB_DISTANCE)
    scene.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"


def main():
    jobs = json.loads(open(script_args()[0], encoding="utf-8").read())
    shells_data = json.loads(open(jobs["shells"], encoding="utf-8").read())
    livery = json.loads(open(jobs["livery"], encoding="utf-8").read())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mats = make_materials(livery)
    geometry = shells_data["geometry"]
    specs = {s["id"]: s for s in shells_data["shells"]}
    report = {}
    items = sorted(jobs["items"], key=lambda it: it["shell"])
    if any(it.get("thumb") for it in items):
        setup_thumbnail_scene(scene, jobs.get("thumbSize", 384))
    for sid in sorted({it["shell"] for it in items}):
        shell = Shell(specs[sid], geometry)
        mine = [it for it in items if it["shell"] == sid]
        for lod in geometry["lods"]:
            # Una época y un LOD cada vez: los nodos del GLB conservan sus nombres (shell, visor, hans_posts…).
            coll = bpy.data.collections.new(f"{sid}-{lod['name']}")
            scene.collection.children.link(coll)
            root = bpy.data.objects.new("helmet", None)
            coll.objects.link(root)
            build_helmet(shell, lod, mats, coll, root)
            strip = [ob for ob in root.children_recursive if ob.name == "visor_strip"]
            for item in mine:
                apply_design(mats, item, livery)
                show_strip = bool(item.get("visorStripColour"))
                for ob in strip:
                    ob.hide_set(not show_strip)
                    ob.hide_render = not show_strip
                root["overcutShell"] = sid
                root["overcutLod"] = lod["name"]
                root["overcutDesign"] = item["designId"]
                export(root, item["out"][lod["name"]])
                entry = report.setdefault(f"{item['designId']}|{sid}", {"designId": item["designId"], "shell": sid, "triangles": {}})
                entry["triangles"][lod["name"]] = triangles(root)
                if item.get("thumb") and lod["name"] == "lod0":
                    os.makedirs(os.path.dirname(item["thumb"]), exist_ok=True)
                    scene.render.filepath = item["thumb"]
                    bpy.ops.render.render(write_still=True)
                    if item.get("review"):
                        for name, view in VIEWS.items():
                            aim_camera(scene.camera, view)
                            scene.render.filepath = f"{item['review']}.{name}.png"
                            bpy.ops.render.render(write_still=True)
                        aim_camera(scene.camera, VIEWS["front34"], THUMB_DISTANCE)
                log("casco", item["designId"], sid, lod["name"], entry["triangles"][lod["name"]])
            for ob in [root] + list(root.children_recursive):
                data = ob.data
                bpy.data.objects.remove(ob)
                if data is not None and data.users == 0:
                    bpy.data.meshes.remove(data)
            bpy.data.collections.remove(coll)
    report = list(report.values())
    with open(jobs["report"], "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=1)


if __name__ == "__main__":
    main()
