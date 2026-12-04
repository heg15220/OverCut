"""El volante de cada coche GLB como nodo propio, `steering_wheel` (RF-3D-05, RF-3D-04, RF-SIM-01; ADR-001).

Uso:
  blender -b --python split_steering.py -- <salida.json> @<fichero con el resto de argumentos, uno por línea>

  Argumentos por coche (el bloque empieza con el LOD0):
    <coche.lod0.glb> --id <id> --wheelbase <m> --head <adelante>,<alto> --lods <r0>,<r1>,<r2> --out <carpeta>
    [--opts <json>]   márgenes del corte (assets.config.json steering.split, con steering.review.<id>.split encima)
    [--digest <hex>]  huella de las entradas (build_assets.py la guarda para no repetir un coche ya separado)
  Globales: [--renders <carpeta>] [--dry]   (--dry: mide, corta y renderiza, sin exportar LOD; para revisar)

Hasta ahora el volante de cada GLB iba soldado a la malla `body` y find_steering.py solo lo medía. Este paso lo
separa para que el visor lo gire con el ángulo de dirección del coche (el motor es dueño del movimiento: SRS §4,
RF-SIM-01/02; la vista solo lee la pose):

  1. Vuelve a medir el LOD0 normalizado (sin separar) con find_steering.measure_mask: la misma medida, los mismos
     triángulos, que data/car-steering.json (determinista: RF-SIM-15/RNF-05).
  2. Completa esos triángulos (la "semilla"; el "aro" es la pieza de aro de la búsqueda geométrica o lo nombrado)
     con las piezas sueltas de alrededor (soldadas a 0,1 mm), en el marco del volante (lado, arriba, normal):
       - la pieza principal (la de más área del aro) da el fondo del volante a lo largo de la normal; va entera si
         al menos wholePartShare de su área cae en el volumen V (contorno del aro + marginM; fondo - backM,
         + faceM) y, si no (soldada a la columna o al salpicadero), solo sus triángulos dentro de V;
       - las demás piezas van enteras o no van, dentro de V y nunca mayores que la principal + smallPartPadM (las
         del aro nombrado, hasta el mayor volante que acepta la medida), y solo sobre la silueta del volante en su
         plano (lo ya tomado, rasterizado, con los huecos rellenos, + footprintPadM): las de la semilla basta con
         que la toquen; las que tienen forma de aro alrededor de una placa nombrada (centradas en la columna, por
         encima y por debajo de ella, o pares de empuñaduras simétricas) también; cualquier otra (botones, levas,
         la pantalla del modelo) tiene que caer dentro. Se repite hasta que no entra nada más.
     La columna, el salpicadero, sus relojes, la barra de luces de delante y el borde de la cabina se quedan en el
     coche. El origen del nodo es el medio de lado de los triángulos del aro que giran (pivotShiftM desde el centro
     medido: un volante es simétrico de izquierda a derecha).
  3. Separa esos polígonos de su malla en `steering_wheel_mesh`, hijo sin transformación de un nodo vacío
     `steering_wheel` (Meshopt reescribe la traslación y la escala del nodo que lleva la malla), con origen en el
     medio del aro medido y su
     marco local (glTF) X = lado, Y = arriba del volante, Z = normal (la columna, hacia el piloto): girar el nodo
     sobre su Z local gira el volante; un ángulo positivo lo gira en sentido antihorario visto por el piloto (la
     parte de arriba hacia la izquierda: curva a la izquierda). Nada se borra: con el nodo a 0° el coche es el de
     antes, sin agujeros.
  4. Exporta <id>.lod0.steer.glb y, diezmando como normalize_car.py (Decimate de colapso encadenado con las
     proporciones de --lods), <id>.lod1.steer.glb y <id>.lod2.steer.glb: el volante sigue siendo su propio nodo en
     cada LOD. build_assets.py los comprime (Meshopt + KTX2) en lugar de los LOD sin separar.

Sin aro que separar (find_steering method "none" o "lcd": solo la pantalla del modelo) no se exporta nada y el
coche queda `fallback` con el motivo: el visor pone entonces su propio aro procedural en la pose medida o supuesta.

Con --renders deja por coche <id>.split.png: cuatro vistas desde detrás del volante, la primera con texturas y el
nodo a 0°, y tres con el nodo en rojo y el coche en gris a 0°, +90° y -90°, y un corte lateral (|x - centro| < 0,12 m) a 0°.
"""

import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args, write_json  # noqa: E402
import find_steering  # noqa: E402

NODE = "steering_wheel"
DRY = False
VERSION = 1
# Defaults of assets.config.json steering.split (build_assets.py always passes them; only for a bare run).
DEFAULTS = {"marginM": 0.03, "backM": 0.05, "faceM": 0.03, "nearM": 0.12, "seedReachM": 0.08,
            "wholePartShare": 0.9, "smallPartPadM": 0.02, "footprintPadM": 0.01,
            "silhouetteCellM": 0.004, "silhouetteCloseM": 0.012, "rimLikeCentreM": 0.015, "rimLikeSpanUpM": 0.03,
            "rimLikeSpanM": 0.05}
# glTF (Y up) -> Blender (Z up): (x, y, z) -> (x, -z, y).
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def parse():
    args = script_args()
    if len(args) == 2 and args[1].startswith("@"):
        with open(args[1][1:], encoding="utf-8") as handle:
            args = [args[0]] + [line.rstrip("\n") for line in handle if line.strip()]
    out, cars, renders = args[0], [], None
    global DRY
    i = 1
    while i < len(args):
        a = args[i]
        if a == "--dry":
            DRY = True; i += 1
        elif a == "--renders":
            renders = os.path.abspath(args[i + 1]); i += 2
        elif a.startswith("--"):
            key, value = a[2:], args[i + 1]
            car = cars[-1]
            if key == "id":
                car["id"] = value
            elif key == "wheelbase":
                car["wheelbase"] = float(value)
            elif key == "head":
                car["head"] = [float(v) for v in value.split(",")]
            elif key == "lods":
                car["lods"] = [float(v) for v in value.split(",")]
            elif key == "out":
                car["out"] = value
            elif key == "digest":
                car["digest"] = value
            elif key == "opts":
                car["opts"] = {**DEFAULTS, **json.loads(value)}
            else:
                raise SystemExit(f"argumento desconocido {a}")
            i += 2
        else:
            cars.append({"path": a, "opts": dict(DEFAULTS)}); i += 1
    return out, cars, renders


def wheel_frame(result):
    """Centre, side, up, normal of the measured wheel (glTF frame)."""
    n = np.array(result["normal"], dtype=np.float64)
    u = np.array(result["up"], dtype=np.float64)
    s = np.cross(u, n)
    return np.array(result["centre"], dtype=np.float64), s / np.linalg.norm(s), u / np.linalg.norm(u), n / np.linalg.norm(n)


def _shift_or(grid, r):
    """Binary dilation of a 2-D grid by r cells (square), numpy only."""
    out = grid.copy()
    for _ in range(r):
        g = out.copy()
        g[1:, :] |= out[:-1, :]
        g[:-1, :] |= out[1:, :]
        g[:, 1:] |= out[:, :-1]
        g[:, :-1] |= out[:, 1:]
        out = g
    return out


def silhouette(tris_su, lo, cell, shape, close_cells):
    """The filled outline of triangles projected on the wheel's plane: rasterised (points spread over each
    triangle), closed by close_cells and with its holes filled (a ring wheel becomes its disc)."""
    grid = np.zeros(shape, dtype=bool)
    if len(tris_su):
        edge = np.max(np.linalg.norm(tris_su - np.roll(tris_su, 1, axis=1), axis=2), axis=1)
        for n in np.unique(np.clip(np.ceil(edge / (cell * 0.7)), 1, 40).astype(int)):
            t = tris_su[np.clip(np.ceil(edge / (cell * 0.7)), 1, 40).astype(int) == n]
            i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1), indexing="ij")
            keep = (i + j) <= n
            w1, w2 = (i[keep] / n), (j[keep] / n)
            pts = t[:, None, 0] * (1 - w1 - w2)[None, :, None] + t[:, None, 1] * w1[None, :, None] + t[:, None, 2] * w2[None, :, None]
            idx = np.floor((pts.reshape(-1, 2) - lo) / cell).astype(int)
            ok = (idx[:, 0] >= 0) & (idx[:, 0] < shape[0]) & (idx[:, 1] >= 0) & (idx[:, 1] < shape[1])
            grid[idx[ok, 0], idx[ok, 1]] = True
    grid = _shift_or(grid, close_cells)
    # Holes: empty cells not reachable from the border.
    outside = np.zeros(shape, dtype=bool)
    outside[0, :], outside[-1, :], outside[:, 0], outside[:, -1] = ~grid[0, :], ~grid[-1, :], ~grid[:, 0], ~grid[:, -1]
    while True:
        grown = _shift_or(outside, 1) & ~grid
        if np.array_equal(grown, outside):
            break
        outside = grown
    filled = ~outside
    # Undo the closing's growth (erode by the same cells) but keep the filled holes.
    eroded = ~_shift_or(~filled, close_cells)
    return eroded


def wheel_mask(result, keep, rim, c, opts):
    """The triangles that turn with the wheel (module docstring, step 2), review counts and the parts taken."""
    centre, side, up, normal = wheel_frame(result)
    width, height = result["rimM"]
    rel = c - centre
    su = np.stack([rel @ side, rel @ up], axis=2)          # (n, 3, 2): every corner on the wheel's plane
    dd = rel @ normal                                       # (n, 3)
    s, u, d = su[:, :, 0].mean(axis=1), su[:, :, 1].mean(axis=1), dd.mean(axis=1)
    area = np.linalg.norm(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]), axis=1) / 2
    outline = (np.abs(s) <= width / 2 + opts["nearM"]) & (np.abs(u) <= height / 2 + opts["nearM"])
    near = np.where((outline & (np.abs(d) <= 0.3)) | keep)[0]
    labels = find_steering.loose_parts(c[near])
    order = np.argsort(labels, kind="stable")
    cuts = np.flatnonzero(np.diff(labels[order])) + 1
    groups = [near[g] for g in np.split(order, cuts)]
    # The main piece: the one with the most rim area (the rim piece of a geometric search, or the largest named
    # piece). Its depth along the normal is the wheel's slab: the rest of the seed also holds pieces of the
    # dashboard behind it (the 1976 Ferrari's and 1986 Tyrrell's dials, the 1993 McLaren's cowl, shift lights
    # named like the wheel: 2008 McLaren, 2018 Ferrari), which must not turn.
    rim_area = [float(area[g][rim[g]].sum()) for g in groups]
    main = int(np.argmax(rim_area))
    mg = groups[main][rim[groups[main]]]
    back, face = float(np.percentile(d[mg], 2)), float(np.percentile(d[mg], 98))

    def inside(m, mb, mf):
        return (np.abs(s) <= width / 2 + m) & (np.abs(u) <= height / 2 + m) & (d >= back - mb) & (d <= face + mf)

    vol = inside(opts["marginM"], opts["backM"], opts["faceM"])
    reach = inside(opts["seedReachM"], opts["backM"], opts["seedReachM"])
    corner_in = (np.abs(su[:, :, 0]) <= width / 2 + opts["marginM"]) & (np.abs(su[:, :, 1]) <= height / 2 + opts["marginM"]) \
        & (dd >= back - opts["backM"]) & (dd <= face + opts["faceM"])
    mask = np.zeros(len(c), dtype=bool)
    counts = {"seed": int(keep.sum()), "rim": int(rim.sum()), "seedDropped": 0, "wholeSeeded": 0, "cutSeeded": 0, "rimLike": 0, "smallParts": 0}
    parts = []
    # The rim-like test (below) only bounds a piece by the largest wheel the measurement accepts and the slab.
    hard_in = (np.abs(su[:, :, 0]) <= find_steering.RIM_WIDTH[1] / 2) & (np.abs(su[:, :, 1]) <= find_steering.RIM_HEIGHT[1] / 2)         & (dd >= back - opts["backM"]) & (dd <= face + opts["faceM"])
    info = []
    for g in groups:
        a = area[g].sum()
        info.append({"g": g, "share_in": area[g][vol[g]].sum() / max(a, 1e-12), "all_in": bool(corner_in[g].all()),
                     "hard_in": bool(hard_in[g].all()), "size": float(np.ptp(c[g].reshape(-1, 3), axis=0).max()),
                     "seeded": bool(keep[g].any()), "named": bool(rim[g].any()), "s": float(np.median(s[g])), "u": float(np.median(u[g])),
                     "smin": float(su[g][:, :, 0].min()), "smax": float(su[g][:, :, 0].max()),
                     "umin": float(su[g][:, :, 1].min()), "umax": float(su[g][:, :, 1].max()), "n": len(g)})
    # No piece but the main one may be larger than it: the cockpit's edge just behind the top of the wheel is part
    # of the seed of a geometric search but wider than the rim (2002 Renault, 2010 McLaren).
    rim_size = info[main]["size"] + opts["smallPartPadM"]
    # The wheel itself: whole, or (welded to the column or the dashboard) only what is in the volume.
    g = info[main]["g"]
    if info[main]["share_in"] >= opts["wholePartShare"]:
        mask[g] = True
        info[main]["kind"] = "whole/main"
    else:
        mask[g[vol[g] | (rim[g] & reach[g])]] = True
        info[main]["kind"] = "cut/main"
    # Every other piece goes whole or not at all, wholly inside the volume and no larger than the rim, and only on
    # the wheel's own outline on its plane (silhouette of what is taken so far, holes filled, footprintPadM
    # around): a piece of the seed (grips, hub, spokes, named buttons) may just touch it; any other piece (buttons,
    # paddles, the model's screen) must lie inside it. The cockpit's edge, its decals, the dashboard's switches
    # and levers beside the wheel and the shift-light bar above it stay in the car (1988 and 1993 McLaren, 2001
    # and 2007 Ferrari, 2016 Red Bull).
    cell = opts["silhouetteCellM"]
    lo = np.array([-width / 2 - 0.12, -height / 2 - 0.12])
    shape = (int(np.ceil((width + 0.24) / cell)), int(np.ceil((height + 0.24) / cell)))
    pad_cells = max(1, int(round(opts["footprintPadM"] / cell)))
    close_cells = max(1, int(round(opts["silhouetteCloseM"] / cell)))

    def cells_of(tris):
        idx = np.floor((su[tris].reshape(-1, 2) - lo) / cell).astype(int)
        return np.clip(idx[:, 0], 0, shape[0] - 1), np.clip(idx[:, 1], 0, shape[1] - 1)

    def rim_like(p):
        """A piece shaped like (part of) the rim around a named plate (2002 and 2006 Williams, 2005
        Jordan, Renault, Sauber, Toyota and Williams name only the plate): no larger than the largest wheel the
        measurement accepts, inside it and the slab, and either centred on the column across both sides or one of
        a mirrored pair of grips."""
        if not p["hard_in"] or p["size"] > find_steering.RIM_WIDTH[1]:
            return False
        # Centred on the column sideways and around it both ways (the cockpit's edge just above the wheel is centred
        # sideways but lies wholly above the column: 2002 Renault, 2005 Williams).
        if abs(p["s"]) <= opts["rimLikeCentreM"] and p["smin"] < -opts["rimLikeSpanM"] and p["smax"] > opts["rimLikeSpanM"]                 and p["umin"] < -opts["rimLikeSpanUpM"] and p["umax"] > opts["rimLikeSpanUpM"]:
            return True
        # A grip and its mirror twin (one may carry a few named triangles: 2005 Sauber).
        return any(q is not p and abs(q["n"] - p["n"]) <= 0.1 * p["n"] and abs(q["s"] + p["s"]) <= opts["rimLikeCentreM"]
                   and abs(q["u"] - p["u"]) <= opts["rimLikeCentreM"] and abs(p["s"]) > opts["rimLikeSpanM"] for q in info)

    # Grown until nothing more joins: a wheel of several loose pieces (2018 Renault, 2020 Mercedes, 2025 Ferrari:
    # grips, plate, buttons) joins piece by piece. Stages: pieces of the seed that touch what is taken, then
    # rim-like pieces that touch it, then any small piece wholly inside it.
    for stage in ("seeded", "rimlike", "small"):
        grown = True
        while grown:
            grown = False
            sil = _shift_or(silhouette(su[mask], lo, cell, shape, close_cells), pad_cells)
            for p in info:
                if "kind" in p:
                    continue
                if stage == "rimlike":
                    if not rim_like(p):
                        continue
                elif not p["all_in"] or (stage == "seeded") != p["seeded"]:
                    continue
                elif p["size"] > (find_steering.RIM_WIDTH[1] if p["named"] else rim_size):
                    # A piece of the rim itself (the model names it like the wheel: the 2005 BAR's lower bar) may
                    # be larger than the main piece; a piece of the cockpit in the seed of a geometric search not.
                    continue
                hit = sil[cells_of(p["g"])]
                if (stage in ("seeded", "rimlike") and hit.any()) or (stage == "small" and hit.all()):
                    mask[p["g"]] = True
                    p["kind"] = stage
                    grown = True
    for p in info:
        g = p["g"]
        if "kind" in p:
            counts[{"whole/main": "wholeSeeded", "cut/main": "cutSeeded", "seeded": "wholeSeeded", "rimlike": "rimLike", "small": "smallParts"}[p["kind"]]] += 1
            taken = g[mask[g]]
            parts.append({"kind": p["kind"], "tris": int(len(taken)),
                          "sud": [round(float(np.median(v[taken])), 3) for v in (s, u, d)], "sizeM": round(p["size"], 3)})
        elif p["seeded"]:
            seeded = keep[g]
            parts.append({"kind": "dropped-seed", "tris": int(seeded.sum()),
                          "sud": [round(float(np.median(v[g[seeded]])), 3) for v in (s, u, d)], "sizeM": round(p["size"], 3)})
        elif p["size"] >= 0.06 and abs(p["s"]) < 0.2 and abs(p["u"]) < 0.17:
            # Review aid: a sizeable piece on the wheel's outline left in the car (with its depth range).
            parts.append({"kind": "left", "tris": int(len(g)), "sud": [round(p["s"], 3), round(p["u"], 3), round(float(np.median(d[g])), 3)],
                          "dRange": [round(float(dd[g].min()), 3), round(float(dd[g].max()), 3)], "sizeM": round(p["size"], 3),
                          "hardIn": p["hard_in"]})
    counts["seedDropped"] = int((keep & ~mask).sum())
    counts["slabM"] = [round(back, 3), round(face, 3)]
    parts.sort(key=lambda p: -p["tris"])
    # The rim's own sideways middle: a wheel is symmetric left to right, so the column is there. The measured
    # centre is the middle of the whole seed, which a lever or a cockpit piece in it pulls aside (2001 Ferrari
    # 3.5 cm, 1988 McLaren 2.5 cm): the node turns about the rim's middle instead.
    # Of the rim's triangles that turn (all of them: a wheel of loose grips and a plate has its main piece on one
    # side, 2018 Renault, 2025 Ferrari).
    ms = su[rim & mask][:, :, 0]
    shift = float((ms.min() + ms.max()) / 2)
    return mask, counts, parts, shift


def gl_matrix(centre, side, up, normal):
    m = Matrix.Identity(4)
    for k in range(3):
        m[k][0], m[k][1], m[k][2], m[k][3] = side[k], up[k], normal[k], centre[k]
    return m


def separate(owners, tri_mask, frame_gl):
    """Moves the polygons of the masked triangles of every owning mesh into one object, NODE, whose local glTF frame
    is `frame_gl`. Returns it."""
    parts = []
    offset = 0
    for ob, poly in owners:
        n = len(poly)
        sel = tri_mask[offset:offset + n]
        offset += n
        if not sel.any():
            continue
        polys = np.zeros(len(ob.data.polygons), dtype=bool)
        polys[np.unique(poly[sel])] = True
        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        ob.data.polygons.foreach_set("select", polys)
        ob.data.vertices.foreach_set("select", np.zeros(len(ob.data.vertices), dtype=bool))
        ob.data.edges.foreach_set("select", np.zeros(len(ob.data.edges), dtype=bool))
        ob.data.update()
        before = set(bpy.context.scene.objects)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
        bpy.ops.mesh.separate(type="SELECTED")
        bpy.ops.object.mode_set(mode="OBJECT")
        parts += [o for o in bpy.context.scene.objects if o not in before]
    if not parts:
        return None
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    wheel = bpy.context.view_layer.objects.active
    world = wheel.matrix_world.copy()
    if wheel.parent:
        wheel.parent = None
    target = C @ frame_gl @ C.inverted()
    wheel.data.transform(target.inverted() @ world)
    # An empty NODE in the wheel's frame with the mesh as its child at identity, like wheel_fl over wheel_fl_mesh:
    # gltf-transform's Meshopt quantization rewrites the translation and scale of the node that holds the mesh
    # (the dequantization), so the frame the runtime turns must be a node without a mesh.
    pivot = bpy.data.objects.new(NODE, None)
    bpy.context.scene.collection.objects.link(pivot)
    pivot.matrix_world = target
    wheel.parent = pivot
    wheel.matrix_parent_inverse = Matrix.Identity(4)
    wheel.matrix_basis = Matrix.Identity(4)
    wheel.name = NODE + "_mesh"
    wheel.data.name = NODE + "_mesh"
    return pivot, wheel


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons)]


def tri_count(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def local_extent(wheel):
    """Extents of the node's vertices in its own frame: side, up, normal (glTF axes; Blender local x, z, -y)."""
    co = np.empty(len(wheel.data.vertices) * 3)
    wheel.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    gl = np.stack([co[:, 0], co[:, 2], -co[:, 1]], axis=1)
    return gl.min(axis=0), gl.max(axis=0)


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_yup=True, export_apply=True,
        export_extras=True, export_image_format="AUTO", use_selection=False,
    )


def decimate(objects, ratio):
    """normalize_car.py decimate: the same collapse, so every LOD keeps the triangle budget it had."""
    if ratio >= 0.999:
        return
    for ob in objects:
        mod = ob.modifiers.new("lod", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)


# ------------------------------------------------------------------ renders

def spin(node, base, deg):
    """The node turned by `deg` about its local glTF +Z (Blender local -Y)."""
    node.matrix_world = base @ Matrix.Rotation(math.radians(deg), 4, Vector((0, -1, 0)))


def render_strip(car_id, node, wheel, result, renders):
    scene = bpy.context.scene
    centre, _, up, normal = wheel_frame(result)
    eye = centre + normal * 0.55 + up * 0.2
    find_steering.look_camera(list(eye), list(centre), 62, clip=0.04)
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 420, 315
    base = node.matrix_world.copy()
    shots = []
    for deg, mode in ((0, "TEXTURE"), (0, "OBJECT"), (90, "OBJECT"), (-90, "OBJECT")):
        scene.display.shading.color_type = mode
        for ob in mesh_objects():
            ob.color = (0.9, 0.1, 0.1, 1.0) if ob == wheel else (0.62, 0.62, 0.62, 1.0)
        spin(node, base, deg)
        path = os.path.join(renders, f"{car_id}.split.{len(shots)}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        shots.append(path)
    node.matrix_world = base
    # A section from the right (0.12 m either side of the centre) at 0°: nothing of the column or the dashboard behind is red.
    find_steering.look_camera([centre[0] + 3.0, centre[1], centre[2]], list(centre), 0, ortho=0.6, clip=3.0 - 0.12, clip_end=3.0 + 0.12)
    path = os.path.join(renders, f"{car_id}.split.{len(shots)}.png")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    shots.append(path)
    # One strip per car: the four shots side by side.
    images = [bpy.data.images.load(p) for p in shots]
    w, h = images[0].size
    strip = np.zeros((h, w * len(images), 4), dtype=np.float32)
    for k, img in enumerate(images):
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        strip[:, k * w:(k + 1) * w] = px.reshape(h, w, 4)
    out = bpy.data.images.new(f"{car_id}.split", w * len(images), h, alpha=True)
    out.pixels.foreach_set(strip.ravel())
    out.filepath_raw = os.path.join(renders, f"{car_id}.split.png")
    out.file_format = "PNG"
    out.save()
    for p, img in zip(shots, images):
        bpy.data.images.remove(img)
        os.remove(p)


# ------------------------------------------------------------------ main

def review_wheel(car, c, owners):
    """A wheel picked by material name (steering.review.<id>.split.wheelMaterials): its triangles in the cockpit,
    compacted like find_steering's named cluster, and their plane (find_steering.plane_of)."""
    import re
    _, names = find_steering.triangles([ob for ob, _ in owners])
    pattern = re.compile(car["opts"]["wheelMaterials"], re.I)
    centre, area, normal = find_steering.frame_of(c)
    wb = car["wheelbase"]
    inbox = (np.abs(centre[:, 0]) < find_steering.COCKPIT_HALF_X) & (centre[:, 1] > 0.2) & (centre[:, 1] < 1.1)         & (centre[:, 2] > -wb + 0.2) & (centre[:, 2] < -0.3)
    pick = inbox & np.array([bool(pattern.search(n.split("|")[0])) for n in names])
    if not pick.any():
        return {}, None
    idx = np.where(pick)[0]
    keep = np.zeros(len(c), dtype=bool)
    keep[idx[find_steering.compact(centre[idx], area[idx], 0.22)]] = True
    ctr, facing, up, width, height, depth = find_steering.plane_of(c, area, normal, keep)
    along = (c[keep].reshape(-1, 3) - ctr) @ facing
    return {"method": "review", "centre": [round(float(v), 4) for v in ctr], "normal": [round(float(v), 4) for v in facing],
            "up": [round(float(v), 4) for v in up], "rimM": [round(width, 3), round(height, 3)],
            "slabM": [round(float(np.percentile(along, 2)), 4), round(float(np.percentile(along, 98)), 4)]}, keep


def split_car(car, renders):
    owners, rims = [], []
    result, _, c, keep = find_steering.measure_mask(car["path"], car["wheelbase"], car["head"], owners, rims)
    row = {"generator": f"split_steering.py v{VERSION}", "method": result.get("method"), "node": NODE}
    if car["opts"].get("wheelMaterials"):
        # steering.review.<id>.split.wheelMaterials: the model's wheel by its materials, where the measurement found
        # something else (the 1994 Ferrari: only its dashboard LCD; its leather rim is not named like a wheel). The
        # node then gets its own frame from those triangles (measuredApart), the screen keeps the measurement's.
        result, keep = review_wheel(car, c, owners)
        rims = [keep]
        row.update({"method": "review", "measuredApart": True})
        if keep is None:
            row.update({"status": "fallback", "reason": "review: ningún triángulo con los materiales de wheelMaterials en la cabina"})
            return row
    if keep is None or result.get("method") == "none":
        row.update({"status": "fallback", "reason": "none: " + (result.get("reason") or "sin volante medido")})
        return row
    if result.get("method") == "lcd":
        row.update({"status": "fallback", "reason": "lcd: solo se encontró la pantalla del modelo, sin aro que separar"})
        return row
    mask, counts, parts, shift = wheel_mask(result, keep, rims[0], c, car["opts"])
    centre, side, up, normal = wheel_frame(result)
    pivot = np.round(centre + side * shift, 4)
    split = separate(owners, mask, gl_matrix(pivot, side, up, normal))
    if split is None:
        row.update({"status": "fallback", "reason": "split: ningún triángulo que separar"})
        return row
    node, wheel = split
    lo, hi = local_extent(wheel)
    row.update({
        "status": "split",
        "pivot": [float(v) for v in pivot],
        "pivotShiftM": round(shift, 4),
        # The measurement's own normal and up (already rounded): the node's local Z and Y.
        "axis": result["normal"],
        "up": result["up"],
        "rimM": result["rimM"],
        "extentM": {"side": [round(float(lo[0]), 3), round(float(hi[0]), 3)],
                    "up": [round(float(lo[1]), 3), round(float(hi[1]), 3)],
                    "normal": [round(float(lo[2]), 3), round(float(hi[2]), 3)]},
        "counts": counts,
        "parts": parts[:40],
        "triangles": [],
    })
    out = car["out"]
    if renders:
        os.makedirs(renders, exist_ok=True)
        try:
            render_strip(car["id"], node, wheel, result, renders)
        except Exception as error:  # noqa: BLE001
            log("render", car["id"], error)
    lods = [] if DRY else sorted(car["lods"], reverse=True)
    for level, ratio in enumerate(lods):
        previous = lods[level - 1] if level else lods[0]
        decimate(mesh_objects(), ratio / previous)
        path = os.path.join(out, f"{car['id']}.lod{level}.steer.glb")
        export(path)
        total = sum(tri_count(o) for o in mesh_objects())
        row["triangles"].append({"level": level, "total": total, "wheel": tri_count(wheel), "file": os.path.basename(path)})
    return row


def main():
    out, cars, renders = parse()
    results = {}
    for car in cars:
        try:
            row = split_car(car, renders)
        except Exception as error:  # noqa: BLE001
            row = {"generator": f"split_steering.py v{VERSION}", "node": NODE, "status": "fallback", "reason": f"error: {error}"}
        row["opts"] = car["opts"]
        row["digest"] = car.get("digest")
        results[car["id"]] = row
        log(car["id"], row["status"], row.get("reason", ""), [t["wheel"] for t in row.get("triangles", [])], row.get("counts"))
        # One JSON per car next to its LODs: build_assets.py merges them (and skips cars already split).
        write_json(os.path.join(car["out"], f"{car['id']}.steer.json"), row)
    write_json(out, results)


if __name__ == "__main__":
    main()
