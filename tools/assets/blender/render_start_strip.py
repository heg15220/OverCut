"""Vista cenital con textura de la recta de salida, para medir la parrilla pintada (RF-3D-03, RF-SIM-10).

Uso:
  blender -b --python render_start_strip.py -- <circuito.glb> <spline.json> <salida.png> [--from -420] [--to 220] [--mpp 0.1]

Renderiza en ortográfica, desde arriba y con las texturas de la malla (Workbench, luz plana), el rectángulo
que contiene la spline entre `from` y `to` metros alrededor de su primer punto (la meta), y escribe junto al
PNG un JSON con el encuadre (centro, metros por píxel, tamaño) para que tools/assets/extract_grid.py
desenrolle la imagen a lo largo de la spline. No modifica el GLB.
"""

import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, script_args, write_json  # noqa: E402


def arg(args, name, default):
    return float(args[args.index(name) + 1]) if name in args else default


def main():
    args = script_args()
    source, spline_path, target = args[0], args[1], args[2]
    s_from, s_to, mpp = arg(args, "--from", -420.0), arg(args, "--to", 220.0), arg(args, "--mpp", 0.1)
    import_glb(source)
    data = json.load(open(spline_path, encoding="utf-8"))
    pts = data["points"]
    n = len(pts)
    # Metres along the spline from its first point, both ways round the lap.
    cum = [0.0]
    for i in range(1, n):
        a, b = pts[i - 1], pts[i]
        cum.append(cum[-1] + math.hypot(b[0] - a[0], b[2] - a[2]))
    total = cum[-1] + math.hypot(pts[0][0] - pts[-1][0], pts[0][2] - pts[-1][2])
    chosen = [p for p, c in zip(pts, cum) if c <= s_to or c - total >= s_from]
    margin = 25.0
    # Blender: x = gltf x, y = -gltf z.
    xs = [p[0] for p in chosen]
    ys = [-p[2] for p in chosen]
    lo_x, hi_x = min(xs) - margin, max(xs) + margin
    lo_y, hi_y = min(ys) - margin, max(ys) + margin
    width_m, height_m = hi_x - lo_x, hi_y - lo_y
    scale = max(width_m, height_m)
    res = int(min(9000, math.ceil(scale / mpp)))
    mpp = scale / res
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = scale
    # Just above the highest road of the strip: bridges, gantries, roofs and trees above it are not seen.
    top = max(p[1] for p in chosen)
    cam.location = ((lo_x + hi_x) / 2, (lo_y + hi_y) / 2, top + 2.5)
    cam.data.clip_start = 0.01
    cam.data.clip_end = 400
    scene.camera = cam
    # EEVEE with a flat white world: decals with alpha (painted lines, rubber) blend as in the game.
    scene.render.engine = "BLENDER_EEVEE"
    world = bpy.data.worlds.new("flat")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.filepath = target
    bpy.ops.render.render(write_still=True)
    write_json(os.path.splitext(target)[0] + ".frame.json", {
        "centreX": (lo_x + hi_x) / 2, "centreY": (lo_y + hi_y) / 2, "scale": scale, "res": res, "mpp": mpp,
        "from": s_from, "to": s_to, "axes": "blender x = gltf x, blender y = -gltf z; image row 0 = +y (top)",
    })


if __name__ == "__main__":
    main()
