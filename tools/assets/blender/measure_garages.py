"""Garajes medidos en la malla (PISTA-FLUIDA PF-1 b; RF-3D-03, RF-3D-05, RF-WKD-02, RNF-07).

    blender -b --python measure_garages.py -- <calles.json> <garajes.json> [--only <regex>] [--preview <carpeta>]

<calles.json>: lo que escribe `node tools/assets/pit_garages.mjs --dump`: por circuito el GLB preparado
(<caché>/out/circuits/<id>.glb, marco glTF de data/splines.json), el lado de los garajes (`side`, + = derecha del
sentido de marcha) y la calle que dibuja la vista sin el apartado de los muros (three/pitLanePose.js pitViewLaneOf
con room: false) en los metros del motor: `lane` = [[s, x, z, rumbo], ...] cada metro de toda la calle, y la fila de
garajes `garageFrom`..`garageTo` (los boxes del motor con margen).

Para cada metro `s` se lanzan rayos horizontales perpendiculares a la calle, hacia los garajes, desde la línea de la
calle a ROW_HEIGHTS sobre el suelo: `front[s]` es la distancia al primer obstáculo (la fachada de los garajes, un
pilar, un muro, una pila de neumáticos) y `back[s]` la del rayo que entra (el fondo). La fachada es el percentil
FACADE_PCT de `front` en la fila de garajes; un garaje abierto es un tramo de ≥ MIN_OPENING_M seguidos con `front` ≥
fachada + OPEN_EXTRA_M (el rayo entra en el garaje). Dentro de cada abertura se mide el rectángulo libre para un coche
(rayos a CAR_ROW_HEIGHTS cada 0,5 m de ancho, de la fachada hacia el fondo): hondo libre por metro (`clear[s]`).

Además, `roomTrack[s]` / `roomGarage[s]`: el sitio libre desde la línea de la calle hacia la pista y hacia los garajes a
la altura de un coche (CAR_ROW_HEIGHTS, hasta ROOM_REACH_M): muros, vallas, postes y pilas que el carril rápido y el de
trabajo de la vista no pueden pisar.

Escribe por circuito: { side, fromS, toS, facadeM, openings: [{fromS, toS, depthM, clear}], front, roomTrack,
roomGarage, print } (metros del motor). Solo lee el GLB (ADR-001).
"""

import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

from common import import_glb, log, script_args, write_json  # noqa: E402

ROW_HEIGHTS = (1.0, 1.6)  # m: por encima de bordillos y de la línea de boxes pintada, por debajo de la puerta
CAR_ROW_HEIGHTS = (0.3, 0.8)  # m: la altura de un coche (morro, pontones, ruedas)
REACH_M = 45.0  # m desde la línea de la calle hacia los garajes
FACADE_PCT = 25  # la fachada: los pilares y muros entre garajes son lo más cercano
OPEN_EXTRA_M = 3.0  # m más allá de la fachada para contar como garaje abierto
MIN_OPENING_M = 3  # m seguidos
ROOM_REACH_M = 15.0  # m: hasta dónde se mide el sitio de cada lado de la línea de la calle (roomTrack, roomGarage)


def make_bvh(objects):
    verts, polys = [], []
    for ob in objects:
        m = ob.matrix_world
        base = len(verts)
        verts.extend(m @ v.co for v in ob.data.vertices)
        polys.extend([base + i for i in p.vertices] for p in ob.data.polygons)
    return BVHTree.FromPolygons(verts, polys, all_triangles=False)


def surfaces(bvh, x, y, start, depth=8):
    found = []
    z = start
    for _ in range(depth):
        hit = bvh.ray_cast(Vector((x, y, z)), Vector((0, 0, -1)), 2e4)
        if hit[0] is None:
            break
        found.append(hit[0].z)
        z = hit[0].z - 0.02
    return found


def ground_along(bvh, pts, top):
    """Suelo bajo cada punto de la calle: la superficie más cercana a la anterior (bajo tejados), la primera la más baja."""
    zs = []
    prev = None
    for _, x, z, _h in pts:
        bx, by = x, -z
        found = surfaces(bvh, bx, by, top if prev is None else prev + 2.5) or surfaces(bvh, bx, by, top)
        g = (min(found) if prev is None else min(found, key=lambda v: abs(v - prev))) if found else prev
        zs.append(g)
        prev = g if g is not None else prev
    return zs


def ray_free(bvh, origin, direction, length):
    hit = bvh.ray_cast(origin, direction, length)
    return length if hit[0] is None else hit[3]


def main():
    args = script_args()
    source, target = args[0], args[1]
    only = re.compile(args[args.index("--only") + 1]) if "--only" in args else None
    data = json.load(open(source, encoding="utf-8"))
    out = json.load(open(target, encoding="utf-8")) if os.path.exists(target) else {}
    for cid, item in data.items():
        if only and not only.search(cid):
            continue
        if not os.path.exists(item["glb"]):
            log("sin GLB", cid)
            continue
        meshes = import_glb(item["glb"])
        bvh = make_bvh(meshes)
        top = max((ob.matrix_world @ Vector(c)).z for ob in meshes for c in ob.bound_box) + 10
        pts = item["lane"]
        side = 1 if item["side"] >= 0 else -1
        zs = ground_along(bvh, pts, top)
        front = []
        frames = []
        room_track = []
        room_garage = []
        for (s, x, z, h), g in zip(pts, zs):
            # glTF (x, z) -> Blender (x, -z); the lane's heading h is in the engine's plane (x, y = glTF z): the
            # right of travel in the engine is (-sin h, cos h) in (x, y_engine) -> Blender (-sin h, -cos h).
            fx, fy = math.cos(h), -math.sin(h)
            rx, ry = -math.sin(h), -math.cos(h)
            nx, ny = rx * side, ry * side
            frames.append((s, x, -z, g, fx, fy, nx, ny))
            if g is None:
                front.append(None)
                room_track.append(None)
                room_garage.append(None)
                continue
            if item["garageFrom"] <= s <= item["garageTo"]:
                d = REACH_M
                for hh in ROW_HEIGHTS:
                    d = min(d, ray_free(bvh, Vector((x, -z, g + hh)), Vector((nx, ny, 0)), REACH_M))
                front.append(round(d, 2))
            else:
                front.append(None)
            # The room a car has on each side of the lane's line at its own height (walls, fences, posts, stacks).
            rt = ROOM_REACH_M
            rg = ROOM_REACH_M
            for hh in CAR_ROW_HEIGHTS:
                rt = min(rt, ray_free(bvh, Vector((x, -z, g + hh)), Vector((-nx, -ny, 0)), ROOM_REACH_M))
                rg = min(rg, ray_free(bvh, Vector((x, -z, g + hh)), Vector((nx, ny, 0)), ROOM_REACH_M))
            room_track.append(round(rt, 2))
            room_garage.append(round(rg, 2))
        valid = [f for f in front if f is not None]
        facade = float(np.percentile(valid, FACADE_PCT)) if valid else None
        openings = []
        if facade is not None:
            run = []
            for k, f in enumerate(front):
                # A garage has a back wall: a ray that meets nothing is a passage between two buildings.
                if f is not None and facade + OPEN_EXTRA_M <= f < REACH_M - 0.5:
                    run.append(k)
                    continue
                if len(run) >= MIN_OPENING_M:
                    openings.append(run)
                run = []
            if len(run) >= MIN_OPENING_M:
                openings.append(run)
        result = []
        for run in openings:
            # The clear depth for a car per metre: rays from just inside the facade towards the back, at the car's
            # heights, at the metre itself and 0.5 m either side along the lane.
            clear = []
            for k in run:
                s, x, y, g, fx, fy, nx, ny = frames[k]
                if g is None:
                    clear.append(0.0)
                    continue
                best = REACH_M
                for off in (-0.5, 0.0, 0.5):
                    for hh in CAR_ROW_HEIGHTS:
                        o = Vector((x + fx * off + nx * (facade - 1.0), y + fy * off + ny * (facade - 1.0), g + hh))
                        best = min(best, ray_free(bvh, o, Vector((nx, ny, 0)), REACH_M) - 1.0)
                clear.append(round(best, 2))
            depth = float(np.median([front[k] for k in run])) - facade
            result.append({"fromS": frames[run[0]][0], "toS": frames[run[-1]][0], "depthM": round(depth, 2), "clear": clear})
        out[cid] = {"side": side, "facadeM": round(facade, 2) if facade is not None else None, "fromS": pts[0][0], "toS": pts[-1][0], "front": front, "roomTrack": room_track, "roomGarage": room_garage, "roomReachM": ROOM_REACH_M, "openings": result, "print": item.get("print")}
        log(cid, "fachada", out[cid]["facadeM"], "garajes abiertos", len(result), [(o["fromS"], o["toS"], o["depthM"]) for o in result][:30])
        write_json(target, out)


main()
