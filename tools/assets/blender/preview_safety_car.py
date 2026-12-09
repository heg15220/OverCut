"""Vistas de revisión del coche de seguridad (RF-3D-06; revisión a ojo de la librea y de las insignias quitadas).

Uso:
  blender -b --python preview_safety_car.py -- <safety-car.lod0.glb> <carpeta salida> [--size 960x540]

Renderiza con EEVEE, fondo transparente y luz de estudio, el morro (front), la zaga (rear), el capó desde arriba
delante (hood) y los dos costados a tres cuartos (front-left, rear-right). Convenio de entrada: el del juego (morro a
-Z en glTF, +Y en Blender tras importar), origen en el eje trasero.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, script_args, world_bbox  # noqa: E402

VIEWS = {
    "front": ((0.0, 7.5, 1.2), (0.0, 2.6, 0.6), 30),
    "rear": ((0.0, -6.2, 1.6), (0.0, -0.9, 0.7), 30),
    "hood": ((0.0, 6.0, 3.2), (0.0, 1.9, 0.8), 28),
    "front-left": ((-4.6, 6.4, 1.7), (0.0, 1.3, 0.6), 34),
    "rear-right": ((4.8, -4.2, 2.0), (0.0, 1.0, 0.7), 34),
}


def main():
    args = script_args()
    source, out = args[0], args[1]
    size = (960, 540)
    if "--size" in args:
        w, h = args[args.index("--size") + 1].split("x")
        size = (int(w), int(h))
    os.makedirs(out, exist_ok=True)
    meshes = import_glb(source)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items} else "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.film_transparent = True
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.9
    scene.world = world
    lo, hi = world_bbox(meshes)
    centre = (lo + hi) / 2
    for at, energy in (((4, 4, 6), 900), ((-5, -3, 5), 600), ((0, 0, 8), 500)):
        light = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        light.data.energy = energy
        light.data.size = 4
        light.location = centre + Vector(at)
        light.rotation_euler = (centre - light.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(light)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name, (eye, look, fov) in VIEWS.items():
        cam.location = Vector(eye)
        cam.rotation_euler = (Vector(look) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.angle = math.radians(fov)
        scene.render.filepath = os.path.join(out, f"{name}.png")
        bpy.ops.render.render(write_still=True)


main()
