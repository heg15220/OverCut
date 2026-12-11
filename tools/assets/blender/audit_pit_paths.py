"""Auditoría de malla de los caminos de boxes dibujados (PISTA-FLUIDA PF-1 a; RF-3D-03, RF-SIM-12, criterio 7.2).

    blender -b --python audit_pit_paths.py -- <caminos.json> <muros.json> [--only <regex>]

<caminos.json>: lo que escribe `node tools/assets/pit_exit_audit.mjs --dump` - por circuito el GLB preparado
(<caché>/out/circuits/<id>.glb, el marco glTF de data/splines.json) y sus caminos `{nombre: [[x, z, fase], ...]}` en
metros glTF (x, z), un punto cada ~0,5 m. Para cada par de puntos seguidos se busca el suelo de la malla (rayo hacia
abajo desde el suelo anterior + SEARCH_UP) y se lanzan rayos horizontales a HEIGHTS sobre el suelo, en el centro del
coche y a ±HALF_WIDTH a su lado. Un rayo del centro que toca la malla antes del punto siguiente es un CRUCE: el coche
atraviesa un muro, una barrera, un edificio o un poste; si solo tocan los laterales es un ROCE (el coche pasa a menos
de medio ancho de algo: un piano alto, una valla, el muro del pit). Escribe por circuito y tipo de camino
(session-exit, race-exit, race-entry, session-entry, y lane-raw: la línea de la calle del motor) los cruces (tramos
seguidos de pares), sus metros y dónde (caja@fase), los roces, y la huella del camino (suma de coordenadas, para que
el test sepa si el camino medido sigue siendo el dibujado).

Solo lee: ningún GLB se modifica (ADR-001).
"""

import json
import os
import re
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

from common import import_glb, log, script_args, write_json  # noqa: E402

HEIGHTS = (0.35, 0.8)  # m sobre el suelo: por encima de pianos y bordillos, por debajo de un tejado de garaje
HALF_WIDTH = 0.85  # m: media anchura de un coche (≈ 1,8-2,0 m), los rayos laterales
SEARCH_UP = 2.5  # m sobre el suelo anterior desde donde se busca el siguiente (bajo los tejados de la calle)
MAX_STEP = 3.0  # m: pares más separados no se prueban (saltos del dibujo, no un camino)


OWNERS = []  # (first polygon index, object name): which object a ray hit, for the report


def make_bvh(objects):
    verts, polys = [], []
    OWNERS.clear()
    for ob in objects:
        m = ob.matrix_world
        base = len(verts)
        OWNERS.append((len(polys), ob.name))
        verts.extend(m @ v.co for v in ob.data.vertices)
        polys.extend([base + i for i in p.vertices] for p in ob.data.polygons)
    return BVHTree.FromPolygons(verts, polys, all_triangles=False)


def owner_of(index):
    name = None
    for first, ob in OWNERS:
        if first > index:
            break
        name = ob
    return name


def surfaces(bvh, x, y, start, depth=8):
    """Alturas de las superficies bajo (x, y) desde `start` hacia abajo (hasta `depth` impactos)."""
    found = []
    z = start
    for _ in range(depth):
        hit = bvh.ray_cast(Vector((x, y, z)), Vector((0, 0, -1)), 2e4)
        if hit[0] is None:
            break
        found.append(hit[0].z)
        z = hit[0].z - 0.02
    return found


def ground(bvh, x, y, prev, top):
    """Altura del suelo bajo (x, y): la superficie más cercana al suelo anterior (bajo un tejado, un pórtico o un
    puente se sigue por el suelo); el primer punto, la más baja (el terreno bajo la calle está a ras de ella)."""
    if prev is None:
        found = surfaces(bvh, x, y, top)
        return min(found) if found else None
    found = surfaces(bvh, x, y, prev + SEARCH_UP)
    if not found:
        found = surfaces(bvh, x, y, top)
    return min(found, key=lambda z: abs(z - prev)) if found else None


def audit_path(bvh, pts, top):
    """Pares (i-1, i) que tocan la malla, con su fase."""
    hits = []
    zs = []
    prev = None
    for x, z, _ in pts:
        bx, by = x, -z  # glTF (x, z) -> Blender (x, -z)
        g = ground(bvh, bx, by, prev, top)
        zs.append(g)
        if g is not None:
            prev = g
    for i in range(1, len(pts)):
        if zs[i - 1] is None or zs[i] is None:
            continue
        a = Vector((pts[i - 1][0], -pts[i - 1][1], 0))
        b = Vector((pts[i][0], -pts[i][1], 0))
        d = b - a
        length = d.length
        if length < 1e-6 or length > MAX_STEP:
            continue
        side = Vector((-d.y, d.x, 0)).normalized()
        touched = None
        centre = False
        # The car's centre line first (a crossing: the car goes through it), then its sides (a brush).
        for off in (0.0, HALF_WIDTH, -HALF_WIDTH):
            for h in HEIGHTS:
                o = a + side * off
                o.z = zs[i - 1] + h
                e = b + side * off
                e.z = zs[i] + h
                ray = e - o
                hit = bvh.ray_cast(o, ray.normalized(), ray.length)
                if hit[0] is not None:
                    touched = f"{owner_of(hit[2])}|h{h}|o{off:+.2f}|z{hit[0].z - zs[i - 1]:.2f}"
                    centre = off == 0.0
                    break
            if touched:
                break
        if touched:
            hits.append((i, length, pts[i][2], touched, centre))
    return hits


COLOURS = {"session-exit": (0, 1, 1), "race-exit": (1, 0.85, 0), "race-entry": (0, 1, 0), "session-entry": (1, 0, 1), "lane-raw": (1, 1, 1)}
MATS = {}


def mat(rgb):
    key = tuple(rgb)
    if key not in MATS:
        m = bpy.data.materials.new(f"m{len(MATS)}")
        m.diffuse_color = (*rgb, 1)
        MATS[key] = m
    return MATS[key]


def polyline(objs, points, radius, rgb):
    if len(points) < 2:
        return
    curve = bpy.data.curves.new("pl", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    sp = curve.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    ob = bpy.data.objects.new("pl", curve)
    ob.data.materials.append(mat(rgb))
    bpy.context.scene.collection.objects.link(ob)
    objs.append(ob)


def render_panel(path, centre, span, size):
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = span
    cam.data.clip_end = 1e6
    cam.location = (centre[0], centre[1], 20000)
    scene.camera = cam
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "FLAT"
    scene.display.shading.color_type = "TEXTURE"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def preview(out_png, item, hits_by_path, top, size=420, span=50.0, grid=3):
    """Vistas cenitales de cerca (span m) de los cruces, en una rejilla grid × grid: los caminos dibujados (sesión-salida
    cian, carrera-salida amarillo, carrera-entrada verde, sesión-entrada magenta), en rojo los pares que tocan la malla,
    la línea de la calle del motor en blanco y los bordes medidos de la pista en negro. Sin cruces: la salida."""
    MATS.clear()
    paths = item["paths"]
    centres = []
    for key, hits in hits_by_path.items():
        pts = paths[key]
        for i, *rest in hits:
            if not rest[-1]:  # crossings only (the centre line), not brushes
                continue
            c = np.array([pts[i][0], -pts[i][1]])
            if all(np.linalg.norm(c - q) > span * 0.45 for q in centres):
                centres.append(c)
    if not centres:
        ex = [p for p in paths[next(k for k in paths if k.startswith("session-exit"))] if p[2] == "exitLine"]
        if ex:
            centres.append(np.array([ex[0][0], -ex[0][1]]))
    views = [(f"{k}", c, span) for k, c in enumerate(centres[: grid * grid])]
    tiles = []
    for name, centre, span in views:
        objs = []
        r = max(0.1, span / size * 0.9)
        # The engine's lane line (white) and the track's measured edges (black), under the drawn paths.
        if item.get("lane"):
            polyline(objs, [Vector((x, -z, top + 1)) for x, z in item["lane"]], r * 0.6, (1, 1, 1))
        for side in ("left", "right"):
            edge = item.get("edges", {}).get(side) or []
            near = [Vector((x, -z, top + 1)) for x, z in edge if abs(x - centre[0]) < span and abs(-z - centre[1]) < span]
            polyline(objs, near, r * 0.5, (0, 0, 0))
        for key, pts in paths.items():
            kind = key.split("@")[0]
            line = [Vector((p[0], -p[1], top + 2)) for p in pts]
            polyline(objs, line, r, COLOURS[kind])
            for i, *_rest in hits_by_path.get(key, []):
                polyline(objs, [Vector((pts[i - 1][0], -pts[i - 1][1], top + 4)), Vector((pts[i][0], -pts[i][1], top + 4))], r * 3, (1, 0, 0))
        tmp = os.path.splitext(out_png)[0] + f".{len(tiles)}.tmp.png"
        render_panel(tmp, centre, span, size)
        img = bpy.data.images.load(tmp, check_existing=False)
        pix = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], img.channels)
        if pix.shape[2] == 3:
            pix = np.concatenate([pix, np.ones(pix.shape[:2] + (1,), np.float32)], axis=2)
        tiles.append(pix)
        bpy.data.images.remove(img)
        os.remove(tmp)
        for ob in objs:
            bpy.data.objects.remove(ob, do_unlink=True)
    while len(tiles) < grid * grid:
        tiles.append(np.zeros((size, size, 4), np.float32))
    rows = [np.concatenate(tiles[r * grid:(r + 1) * grid], axis=1) for r in range(grid)]
    full = np.concatenate(rows[::-1], axis=0)
    for k in range(1, grid):
        full[:, k * size - 1:k * size + 1, :3] = 1
        full[k * size - 1:k * size + 1, :, :3] = 1
    image = bpy.data.images.new("prev", full.shape[1], full.shape[0], alpha=True)
    image.pixels[:] = full.ravel()
    image.filepath_raw = out_png
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


def main():
    args = script_args()
    source, target = args[0], args[1]
    only = re.compile(args[args.index("--only") + 1]) if "--only" in args else None
    previews = args[args.index("--preview") + 1] if "--preview" in args else None
    data = json.load(open(source, encoding="utf-8"))
    out = json.load(open(target, encoding="utf-8")) if os.path.exists(target) else {}
    for cid, item in data.items():
        if only and not only.search(cid):
            continue
        if not os.path.exists(item["glb"]):
            log("sin GLB", cid, item["glb"])
            continue
        meshes = import_glb(item["glb"])
        bvh = make_bvh(meshes)
        top = max((ob.matrix_world @ Vector(c)).z for ob in meshes for c in ob.bound_box) + 10
        result = {"print": 0.0}
        hits_by_path = {}
        for name, pts in item["paths"].items():
            kind, box = name.split("@")
            hits = audit_path(bvh, pts, top)
            hits_by_path[name] = hits
            k = result.setdefault(kind, {"crossings": 0, "metres": 0.0, "where": [], "brushes": 0, "brushMetres": 0.0})
            last = None
            last_brush = None
            for i, length, phase, what, centre in hits:
                if centre:
                    if last is None or i != last + 1:
                        k["crossings"] += 1
                        k["where"].append(f"{box}:{phase}@{i}")
                        k.setdefault("objects", {})
                        k["objects"][what] = k["objects"].get(what, 0) + 1
                    k["metres"] += length
                    last = i
                else:
                    if last_brush is None or i != last_brush + 1:
                        k["brushes"] += 1
                    k["brushMetres"] += length
                    last_brush = i
            if kind != "lane-raw":
                result["print"] += sum(p[0] + p[1] for p in pts)
        result["print"] = round(result["print"], 1)
        out[cid] = result
        if previews:
            os.makedirs(previews, exist_ok=True)
            try:
                preview(os.path.join(previews, f"{cid}.png"), item, hits_by_path, top)
            except Exception as error:  # a preview never stops the audit
                log("sin vista", cid, error)
        log(cid, {k: (v["crossings"], round(v["metres"])) for k, v in result.items() if k != "print"})
        write_json(target, out)


main()
