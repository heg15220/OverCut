"""Vista cenital de revisión de la calle de boxes (HUD-PIT HP-4 §5.2 capa 1; RF-3D-03, criterio 7.2 con la revisión
manual de la enmienda de CLAUDE.md) -> <id>.review.png.

Uso:
  blender -b --python review_pitlane.py -- <circuito preparado.glb> <spline alineada.json> <id>.track.json
          <calle.pitlane.json> <salida.review.png> [--marks <marcas.track.json>] [--panel 760] [--focus s0:s1]

Cuatro paneles sobre la malla (color de textura sin luz), en un PNG de 2 × 2:
  arriba izquierda   toda la calle (con 120 m de margen)
  arriba derecha     la entrada: los primeros ~260 m de la calle y lo que hay antes en pista
  abajo izquierda    los boxes (boxFrom..boxTo) y la línea de meta, o con --focus s0:s1 ese tramo de pista
  abajo derecha      la salida: los últimos ~260 m de la calle
Trazos: eje de la pista en rojo, bordes del motor (wl/wr de track.json, los que usa engine/trackData.js) en blanco
fino, calle en cian, boxes en amarillo grueso, entrada en verde, salida en magenta, línea pintada de entrada
(`entryLine`) y límite (`limitFrom`/`limitTo`) como travesaños naranjas. Rejilla (s, d) de la pista en gris: líneas
paralelas al eje cada 10 m del lado del pit y travesaños cada 20 m, con su s (metros desde la meta) rotulado cada
40 m en los paneles de detalle; así se leen los puntos de control `review.pit.lane` [[s, d], ...] (d + = izquierda).
No escribe nada más que el PNG (y sus paneles temporales, que borra).
"""

import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, log, script_args  # noqa: E402

STEP = 2.0


def parse():
    args = script_args()
    if len(args) < 5:
        raise SystemExit(__doc__)
    opts = {"marks": None, "panel": 760.0, "focus": None}
    i = 5
    while i < len(args):
        key = args[i].lstrip("-")
        if key not in opts:
            raise SystemExit(f"argumento desconocido {args[i]}")
        opts[key] = args[i + 1] if key in ("marks", "focus") else float(args[i + 1])
        i += 2
    return args[:5], opts


def frame(data):
    pts = np.array([[x, -z] for x, _, z in data["points"]], dtype=np.float64)
    h = np.array([y for _, y, _ in data["points"]], dtype=np.float64)
    ahead = np.roll(pts, -5, axis=0) - np.roll(pts, 5, axis=0)
    tan = ahead / np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
    nrm = np.stack([-tan[:, 1], tan[:, 0]], axis=1)
    return pts, h, nrm


def at(pts, nrm, n, s_m, d_m):
    f = s_m / STEP
    k0 = math.floor(f)
    t = f - k0
    a, b = int(k0) % n, int(k0 + 1) % n
    base = pts[a] * (1 - t) + pts[b] * t
    nv = nrm[a] * (1 - t) + nrm[b] * t
    return base + nv / max(float(np.linalg.norm(nv)), 1e-9) * d_m


def key_of(pts, p, n, near=None):
    if near is None:
        idx = int(np.argmin(((pts - p) ** 2).sum(axis=1)))
        return idx if idx <= n // 2 else idx - n
    window = np.arange(near - 15, near + 81)
    return int(window[int(np.argmin(((pts[window % n] - p) ** 2).sum(axis=1)))])


MATS = {}


def mat(name, rgb):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*rgb, 1)
        MATS[name] = m
    return MATS[name]


def polyline(objs, name, points, radius, colour, rgb):
    if len(points) < 2:
        return
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    sp = curve.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    ob = bpy.data.objects.new(name, curve)
    ob.data.materials.append(mat(colour, rgb))
    bpy.context.scene.collection.objects.link(ob)
    objs.append(ob)


def label(objs, text, where, size, rgb=(1, 1, 1)):
    curve = bpy.data.curves.new("lbl", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    ob = bpy.data.objects.new("lbl", curve)
    ob.location = where
    ob.data.materials.append(mat(f"t{rgb}", rgb))
    bpy.context.scene.collection.objects.link(ob)
    objs.append(ob)


def render(path, centre, span, size):
    scene = bpy.context.scene
    cam = bpy.data.objects.new("rev_cam", bpy.data.cameras.new("rev_cam"))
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
    scene.render.film_transparent = False
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def main():
    (glb, spline_path, track_path, lane_path, out), opts = parse()
    out = os.path.abspath(out).replace("\\", "/")
    data = json.load(open(spline_path, encoding="utf-8"))
    track = json.load(open(track_path, encoding="utf-8"))
    lane = json.load(open(lane_path, encoding="utf-8"))
    marks = (json.load(open(opts["marks"], encoding="utf-8")).get("pit") if opts["marks"] else None) or track.get("pit") or {}
    meshes = import_glb(glb)
    pts, h, nrm = frame(data)
    n = len(pts)
    if track.get("points") and len(track["points"]) * 3 == 2 * n:
        # Tramos enderezados (Monza): el eje y la rejilla del motor, como extract_pitlane.py engine_frame.
        raw = track["points"]
        six = np.array([[raw[i] / 10.0, -raw[i + 1] / 10.0] for i in range(0, len(raw), 2)], dtype=np.float64)
        m6 = len(six)
        pts = np.array([six[(k // 3) % m6] + (six[(k // 3 + 1) % m6] - six[(k // 3) % m6]) * ((k % 3) / 3.0) for k in range(n)])
        ahead = np.roll(pts, -5, axis=0) - np.roll(pts, 5, axis=0)
        tan = ahead / np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
        nrm = np.stack([-tan[:, 1], tan[:, 0]], axis=1)
    top = max((ob.matrix_world @ Vector(c)).z for ob in meshes for c in ob.bound_box)
    z_draw = top + 5
    sign = 1 if lane.get("side") == "left" else -1
    lp = np.array([[x, -z] for x, _, z in lane["points"]], dtype=np.float64)
    seg = np.linalg.norm(np.diff(lp, axis=0), axis=1)
    along = np.concatenate([[0.0], np.cumsum(seg)])
    total = float(along[-1])
    keys = []
    for p in lp:
        keys.append(key_of(pts, p, n, keys[-1] if keys else None))
    keys = np.array(keys)
    s_in, s_out = keys[0] * STEP, keys[-1] * STEP
    if s_out < s_in:
        s_out += n * STEP

    def lane_at(share):
        s = share * total
        return np.array([np.interp(s, along, lp[:, 0]), np.interp(s, along, lp[:, 1])])

    def lane_slice(a, b):
        sel = (along >= a * total) & (along <= b * total)
        part = lp[sel]
        return np.vstack([lane_at(a), part, lane_at(b)])

    box = lane.get("box", {})
    bf, bt = box.get("fromShare"), box.get("toShare")
    size = int(opts["panel"])
    wl = np.array(track["wl"]) / 10.0
    wr = np.array(track["wr"]) / 10.0
    tstep = float(track.get("stepM", 6))
    panels = []
    lo_s, hi_s = s_in - 140, s_out + 140

    def bounds(points, pad):
        lo, hi = points.min(axis=0) - pad, points.max(axis=0) + pad
        return (lo + hi) / 2, float(max(hi - lo))

    approach = np.array([at(pts, nrm, n, s, 0) for s in np.arange(s_in - 200, s_in + 1, 10)])
    leave = np.array([at(pts, nrm, n, s, 0) for s in np.arange(s_out, s_out + 201, 10)])
    first = lane_slice(0, min(1.0, 260 / total))
    last = lane_slice(max(0.0, 1 - 260 / total), 1.0)
    views = [("todo", *bounds(lp, 120), False)]
    views.append(("entrada", *bounds(np.vstack([first, approach[-12:]]), 25), True))
    if opts["focus"]:
        f0, f1 = (float(v) for v in opts["focus"].split(":"))
        near = [at(pts, nrm, n, s, -sign * 10) for s in np.arange(f0, f1 + 1, 10)]
        mine = [p for p, k in zip(lp, keys) if f0 <= k * STEP <= f1]
        views.append((f"s {f0:.0f}..{f1:.0f}", *bounds(np.array(near + mine), 15), True))
    elif bf is not None and bt is not None:
        views.append(("boxes", *bounds(lane_slice(bf, bt), 30), True))
    else:
        views.append(("boxes", *bounds(lp, 40), True))
    views.append(("salida", *bounds(np.vstack([last, leave[:12]]), 25), True))

    for name, centre, span, detail in views:
        objs = []
        r = max(0.12, span / size * 1.1)
        # Eje y bordes del motor (de lo_s a hi_s).
        ss = np.arange(lo_s - 200, hi_s + 200, STEP)
        axis = [Vector((*at(pts, nrm, n, s, 0), z_draw)) for s in ss]
        polyline(objs, "axis", axis, r, "red", (1, 0, 0))
        for side, arr, rgb in ((1, wl, (1, 1, 1)), (-1, wr, (1, 1, 1))):
            edge = [Vector((*at(pts, nrm, n, s, side * arr[int(round(s / tstep)) % len(arr)]), z_draw)) for s in ss]
            polyline(objs, f"edge{side}", edge, r * 0.5, "white", rgb)
        if detail:
            # Rejilla (s, d) del lado del pit.
            for d in range(10, 101, 10):
                g = [Vector((*at(pts, nrm, n, s, sign * d), z_draw - 1)) for s in ss]
                polyline(objs, f"g{d}", g, r * 0.35, "grey", (0.15, 0.15, 0.15) if d % 50 else (0.05, 0.05, 0.3))
            s0 = int(math.floor((lo_s - 200) / 20) * 20)
            for s in range(s0, int(hi_s + 200), 20):
                a, b = at(pts, nrm, n, s, -sign * 12), at(pts, nrm, n, s, sign * 100)
                polyline(objs, f"t{s}", [Vector((*a, z_draw - 1)), Vector((*b, z_draw - 1))], r * 0.35, "grey", (0.15, 0.15, 0.15))
                if s % 40 == 0:
                    p = at(pts, nrm, n, s, -sign * 16)
                    label(objs, str(s), (p[0], p[1], z_draw + 2), span / 32, (1, 1, 0.2))
            for d in (20, 40, 60, 80):
                p = at(pts, nrm, n, (s_in + s_out) / 2 if name not in ("entrada", "salida") else (s_in if name == "entrada" else s_out), sign * d)
                label(objs, f"d{sign * d}", (p[0], p[1], z_draw + 2), span / 40, (0.4, 1, 1))
        # Calle, boxes, entrada y salida.
        polyline(objs, "lane", [Vector((x, y, z_draw + 1)) for x, y in lp], r, "cyan", (0, 1, 1))
        if bf is not None and bt is not None:
            polyline(objs, "box", [Vector((x, y, z_draw + 1.5)) for x, y in lane_slice(bf, bt)], r * 2.2, "yellow", (1, 0.9, 0))
        polyline(objs, "in", [Vector((x, y, z_draw + 2)) for x, y in lane_slice(0, min(1, 16 / total))], r * 2.8, "green", (0, 1, 0))
        polyline(objs, "out", [Vector((x, y, z_draw + 2)) for x, y in lane_slice(max(0, 1 - 16 / total), 1)], r * 2.8, "magenta", (1, 0, 1))
        for key in ("entryLine", "limitFrom", "limitTo", "lineShare"):
            share = lane.get("lineShare") if key == "lineShare" else marks.get(key)
            if share is None:
                continue
            p = lane_at(share)
            q = lane_at(min(1, share + 2 / total)) - lane_at(max(0, share - 2 / total))
            q = q / max(np.linalg.norm(q), 1e-9)
            perp = np.array([-q[1], q[0]]) * (5 if key != "lineShare" else 9)
            rgb = (1, 1, 1) if key == "lineShare" else (1, 0.5, 0)
            polyline(objs, key, [Vector((*(p - perp), z_draw + 3)), Vector((*(p + perp), z_draw + 3))], r * 1.6, key, rgb)
        label(objs, name, (centre[0] - span * 0.4, centre[1] + span * 0.45, z_draw + 3), span / 22, (1, 1, 1))
        path = os.path.splitext(out)[0] + f".{len(panels)}.tmp.png"
        render(path, centre, span, size)
        panels.append(path)
        for ob in objs:
            bpy.data.objects.remove(ob, do_unlink=True)
        log("panel", name, f"{span:.0f} m")

    tiles = []
    for path in panels:
        img = bpy.data.images.load(path, check_existing=False)
        pix = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], img.channels)
        if pix.shape[2] == 3:
            pix = np.concatenate([pix, np.ones(pix.shape[:2] + (1,), np.float32)], axis=2)
        tiles.append(pix)
        bpy.data.images.remove(img)
        os.remove(path)
    # Las filas de pixels de Blender van de abajo arriba: la fila de arriba del PNG es la última.
    top_row = np.concatenate([tiles[0], tiles[1]], axis=1)
    bottom_row = np.concatenate([tiles[2], tiles[3]], axis=1)
    full = np.concatenate([bottom_row, top_row], axis=0)
    full[:, size - 2:size + 2, :3] = 1
    full[size - 2:size + 2, :, :3] = 1
    image = bpy.data.images.new("review", full.shape[1], full.shape[0], alpha=True)
    image.pixels[:] = full.ravel()
    image.filepath_raw = out
    image.file_format = "PNG"
    image.save()
    log("revisión", out, f"calle {total:.0f} m, de s = {s_in:.0f} a {s_out:.0f} m")


if __name__ == "__main__":
    main()
