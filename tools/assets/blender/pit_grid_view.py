"""Vistas cenitales con la rejilla (s, d) de la pista para revisar a mano una calle de boxes (PISTA-FLUIDA PF-1;
RF-3D-03, criterio 7.2 con revisión manual).

    blender -b --python pit_grid_view.py -- <circuito preparado.glb> <spline alineada.json> <track.json> <salida.png>
            --side left|right --windows s0:s1[,s0:s1...] [--lane calle.json] [--points puntos.json] [--panel 900]
            [--dmax 60]

Un panel por ventana `s0:s1` (metros de pista desde la meta, en el sentido de carrera), en una tira vertical: eje en
rojo, bordes medidos (wl/wr) en blanco, rejilla del lado del pit cada 5 m de `d` (rotulada cada 10 m, d + = izquierda,
como `review.pit.lane` y extract_pitlane.py) y travesaños cada 10 m de `s` (rotulados cada 20 m); con --lane, la calle
del motor ([[x, z], ...] glTF) en cian; con --points, puntos de control [[s, d], ...] en magenta (d null = el borde).
Mismo marco que review_pitlane.py (tramos enderezados de track.json incluidos). Solo escribe el PNG.
"""

import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import import_glb, log, script_args  # noqa: E402
import review_pitlane as R  # noqa: E402


def main():
    args = script_args()
    glb, spline_path, track_path, out = args[:4]
    opts = {"side": "left", "windows": None, "lane": None, "points": None, "panel": "900", "dmax": "60"}
    i = 4
    while i < len(args):
        opts[args[i].lstrip("-")] = args[i + 1]
        i += 2
    data = json.load(open(spline_path, encoding="utf-8"))
    track = json.load(open(track_path, encoding="utf-8"))
    meshes = import_glb(glb)
    pts, _h, nrm = R.frame(data)
    n = len(pts)
    if track.get("points") and len(track["points"]) * 3 == 2 * n:
        raw = track["points"]
        six = np.array([[raw[k] / 10.0, -raw[k + 1] / 10.0] for k in range(0, len(raw), 2)], dtype=np.float64)
        m6 = len(six)
        pts = np.array([six[(k // 3) % m6] + (six[(k // 3 + 1) % m6] - six[(k // 3) % m6]) * ((k % 3) / 3.0) for k in range(n)])
        ahead = np.roll(pts, -5, axis=0) - np.roll(pts, 5, axis=0)
        tan = ahead / np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
        nrm = np.stack([-tan[:, 1], tan[:, 0]], axis=1)
    top = max((ob.matrix_world @ Vector(c)).z for ob in meshes for c in ob.bound_box)
    z = top + 5
    sign = 1 if opts["side"] == "left" else -1
    wl = np.array(track["wl"]) / 10.0
    wr = np.array(track["wr"]) / 10.0
    tstep = float(track.get("stepM", 6))
    size = int(opts["panel"])
    dmax = float(opts["dmax"])
    lane = json.load(open(opts["lane"], encoding="utf-8")) if opts["lane"] else None
    cps = json.load(open(opts["points"], encoding="utf-8")) if opts["points"] else None
    tiles = []
    meta = []
    for w in opts["windows"].split(","):
        s0, s1 = (float(v) for v in w.split(":"))
        objs = []
        corner = np.array([R.at(pts, nrm, n, s, d) for s in (s0, s1) for d in (-sign * 15, sign * dmax)])
        lo, hi = corner.min(axis=0) - 5, corner.max(axis=0) + 5
        centre, span = (lo + hi) / 2, float(max(hi - lo))
        r = max(0.08, span / size * 1.0)
        ss = np.arange(s0 - 40, s1 + 40, R.STEP)
        R.polyline(objs, "axis", [Vector((*R.at(pts, nrm, n, s, 0), z)) for s in ss], r, "red", (1, 0, 0))
        for side, arr in ((1, wl), (-1, wr)):
            edge = [Vector((*R.at(pts, nrm, n, s, side * arr[int(round(s / tstep)) % len(arr)]), z)) for s in ss]
            R.polyline(objs, f"e{side}", edge, r * 0.7, "white", (1, 1, 1))
        for d in range(5, int(dmax) + 1, 5):
            g = [Vector((*R.at(pts, nrm, n, s, sign * d), z - 1)) for s in ss]
            R.polyline(objs, f"g{d}", g, r * (0.5 if d % 10 else 0.8), "grey" if d % 10 else "dgrey", (0.25, 0.25, 0.25) if d % 10 else (0.05, 0.05, 0.4))
            if d % 10 == 0:
                p = R.at(pts, nrm, n, s0 + (s1 - s0) * 0.08, sign * d)
                R.label(objs, f"{sign * d}", (p[0], p[1], z + 2), span / 45, (0.4, 1, 1))
        for s in range(int(math.floor(s0 / 10) * 10), int(s1) + 1, 10):
            a, b = R.at(pts, nrm, n, s, -sign * 15), R.at(pts, nrm, n, s, sign * dmax)
            R.polyline(objs, f"t{s}", [Vector((*a, z - 1)), Vector((*b, z - 1))], r * (0.5 if s % 20 else 0.9), "tgrey", (0.3, 0.3, 0.3))
            if s % 20 == 0:
                p = R.at(pts, nrm, n, s, -sign * 11)
                R.label(objs, str(s), (p[0], p[1], z + 2), span / 40, (1, 1, 0.2))
        if lane:
            R.polyline(objs, "lane", [Vector((x, -zz, z + 1)) for x, zz in lane], r * 1.2, "cyan", (0, 1, 1))
        if cps:
            for s, d in cps:
                if s < s0 - 20 or s > s1 + 20:
                    continue
                dd = d if d is not None else sign * ((wl if sign > 0 else wr)[int(round(s / tstep)) % len(wl)])
                p = R.at(pts, nrm, n, s, dd)
                R.polyline(objs, "cp", [Vector((p[0] - 0.8, p[1], z + 3)), Vector((p[0] + 0.8, p[1], z + 3))], r * 2.5, "magenta", (1, 0, 1))
        meta.append({"window": w, "centre": [float(centre[0]), float(centre[1])], "span": span, "size": size})
        path = os.path.splitext(out)[0] + f".{len(tiles)}.tmp.png"
        R.render(path, centre, span, size)
        img = bpy.data.images.load(path, check_existing=False)
        pix = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], img.channels)
        if pix.shape[2] == 3:
            pix = np.concatenate([pix, np.ones(pix.shape[:2] + (1,), np.float32)], axis=2)
        tiles.append(pix)
        bpy.data.images.remove(img)
        os.remove(path)
        for ob in objs:
            bpy.data.objects.remove(ob, do_unlink=True)
        log("panel", w)
    full = np.concatenate(tiles[::-1], axis=0)
    image = bpy.data.images.new("grid", full.shape[1], full.shape[0], alpha=True)
    image.pixels[:] = full.ravel()
    image.filepath_raw = out
    image.file_format = "PNG"
    image.save()
    # Panel frames (top to bottom) for reading points off the picture: pixel (px, py) of panel k is Blender
    # (cx + (px / size − 0.5) · span, cy − (py / size − 0.5) · span), glTF (x, z) = (bx, −by).
    with open(os.path.splitext(out)[0] + ".panels.json", "w", encoding="utf-8") as handle:
        json.dump(meta, handle)


main()
