"""Volante de cada coche normalizado (RF-3D-05, CAM-C4 VIEW-15; ADR-001).

Uso:
  blender -b --python find_steering.py -- <salida.json> <coche.lod0.glb> [<coche.lod0.glb> ...]
  blender -b --python find_steering.py -- <salida.json> @<fichero con el resto de argumentos, uno por línea>
      [--renders <carpeta>] [--wheelbase <id>=<m> ...] [--head <id>=<adelante>,<alto> ...]
      [--visor <adelante>,<alto>,<mira adelante>,<mira alto>,<campo horizontal>] [--eye <detrás>,<encima>]
      [--on-rim <liftM>,<widthShare>] [--plate <id>=<ancho>,<alto> ...]

Busca el volante en el marco del GLB normalizado (metros, Y arriba, morro a -Z, origen en el eje trasero a nivel
del suelo; el mismo que `metrics.wheelHubs`) y escribe, por coche:

  centre   centro del aro [x, y, z]
  normal   dirección hacia la que mira la cara del volante (hacia el piloto: +Z, sin guiñada, inclinada entre
           -30° (cara mirando hacia abajo, arriba del aro hacia el piloto) y 45° (hacia arriba); TILT_RANGE)
  up       eje "arriba" en el plano del volante
  rimM     [ancho, alto] del aro; slabM [atrás, cara] su fondo a lo largo de la normal desde el centro (no está
           con method "lcd": entonces solo se encontró la pantalla del modelo, no el aro)
  lcd      centro y tamaño de la pantalla del modelo, si tiene un material de pantalla de tamaño creíble en el aro
  screen   { centre, onSurface }: dónde va la pantalla, en la superficie del volante arriba en el centro
  method   "names", "names+geometry", "geometry", "lcd" (lo nombrado es solo la pantalla del modelo y no hay aro
           por geometría alrededor: centre, normal y up son los de la pantalla, sin rimM) o "none" (sin volante
           encontrado: motivo en `reason`)

Método por nombre: triángulos cuyo material u objeto se llama como un volante (steer, wheel, stwhl, sw_, volante,
lcd...) dentro de la caja de la cabina (|x| < 0,3 m, sobre el suelo, entre ejes) y delante de la cabeza del coche
procedural de la era (--head, llevada al GLB); las ruedas de carretera quedan fuera por la caja. Si lo nombrado
mide menos de NAMED_MIN_WIDTH de ancho (solo el cubo, la pantalla o el salpicadero), el aro lo da la geometría.
Método geométrico (geometry_wheel): piezas sueltas de la cabina; el aro es una pieza centrada con forma de aro
(RIM_*: ancho, proporción, fondo, mirando adelante o atrás) cerca de la posición esperada (PRIOR_*), y se le
suman las piezas pequeñas que caen en su caja (botones, empuñaduras, pantalla).

Con --renders deja tres imágenes por coche: la vista desde detrás del volante con la pantalla colocada (verde),
un corte lateral (solo |x| < 0,2 m) y la cámara Visor del juego (--visor) con la pantalla donde la ponía el
desplazamiento global wheelDisplay.assetOffset (amarillo); en el resultado, `_side` da los puntos del corte
(centro del aro, pantalla, cámara Visor, pantalla antigua) para marcarlos sobre la imagen.

Con --eye (cameras.json driverEye.fromWheel, que pasa build_assets.py) calcula además el ojo del piloto del coche
medido, `eye`: detrás y encima del centro del volante en el marco del GLB (el mismo cálculo que
three/assets/steering.js driverEyeOf), con `eyeClearM` (distancia a la malla más cercana por rayos en 26
direcciones) y `eyeOpenShare` (parte de los rayos hacia delante y arriba que salen libres: ~0 si el ojo cae dentro
de la carrocería), `eyeSeesScreen` (el rayo del ojo a la pantalla llega a ella sin tocar antes la malla) y
`eyeSeesRoad` (el rayo hacia el punto de mira de la cámara Visor sale libre del coche). En una cabina más corta que
driverEye.fromWheel.behindM (el ojo dentro del respaldo o del reposacabezas) el ojo avanza hacia el volante hasta
ver la pantalla con la cabina abierta encima, y el coche lleva su propio `eyeBehindM` (eye_in_open). La cámara
Visor de las imágenes sale entonces de ese ojo (`.visor.png`) y la antigua, de la cabeza del coche procedural (`.visorHead.png`).

Con --on-rim (cameras.json wheelDisplay.onRim) y --plate (tamaño de la pantalla de la era de cada coche) coloca la
pantalla como three/assets/steering.js wheelScreenPose y comprueba que no se mete en la malla: `screenOccluded` es
la parte de una rejilla de 5x3 puntos de la pantalla con malla delante (hacia el piloto) a menos de
OCCLUDE_REACH_M; `.wheel.png` es un corte lateral del volante por su centro con la pantalla (verde).
"""

import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, log, write_json, script_args  # noqa: E402

# "wheel" alone also names steering wheels (RB06WHEEL, Wheel1Mtl, FERRARIWHEEL...), and so does "whl" (BARWHL,
# JORWHL, and the 1997 McLaren's COULTWHL, whose only "wheel" is a WHEELBACK plate 0.2 m ahead, behind the
# dashboard): the road wheels never reach the cockpit box, so a material of theirs cannot be picked there.
# "stw" too (the 1997 Benetton's FA15_STW: the whole wheel, 22.500 triangles, that nothing else named; without it
# the rim was a flat BENCPIT97 dashboard panel 12 cm ahead of it, and split_steering.py had nothing to turn).
NAME = re.compile(r"steer|wheel|whl|volante|(^|[^a-z])sw($|[^a-z])|sw_|_sw|(^|[^a-z])stw($|[^a-z])|lcd|display", re.I)
NOT_NAME = re.compile(r"hub|blur|nut|(^|_)rim|cover|windlet|screw|tyre|tire|laptop", re.I)
SCREEN = re.compile(r"lcd|display", re.I)

COCKPIT_HALF_X = 0.30
# Visor onboard for the renders: ahead and up from the head, aim ahead and height, horizontal FOV (deg).
# build_assets.py passes data/balance/cameras.json onboard "visor"; these are only the defaults.
VISOR = [0.08, 0.02, 30.0, 0.55, 114.19]
# Driver's eye from the measured wheel: metres behind (+Z of the GLB) and above its centre (--eye).
EYE = None
# The screen on the wheel as the game places it (--on-rim liftM,widthShare; --plate per car: the era's size).
ON_RIM = None
PLATES = {}


def parse():
    args = script_args()
    if len(args) == 2 and args[1].startswith("@"):
        # <salida.json> @<fichero>: the rest of the arguments, one per line (157 cars pass Windows' 32k command line).
        with open(args[1][1:], encoding="utf-8") as handle:
            args = [args[0]] + [line.rstrip("\n") for line in handle if line.strip()]
    out, files, renders, wheelbase, head = args[0], [], None, {}, {}
    global VISOR, EYE, ON_RIM
    i = 1
    while i < len(args):
        if args[i] == "--renders":
            renders = args[i + 1]; i += 2
        elif args[i] == "--on-rim":
            ON_RIM = [float(v) for v in args[i + 1].split(",")]; i += 2
        elif args[i] == "--plate":
            key, value = args[i + 1].split("="); PLATES[key] = [float(v) for v in value.split(",")]; i += 2
        elif args[i] == "--eye":
            EYE = [float(v) for v in args[i + 1].split(",")]; i += 2
        elif args[i] == "--visor":
            VISOR = [float(v) for v in args[i + 1].split(",")]; i += 2
        elif args[i] == "--wheelbase":
            key, value = args[i + 1].split("="); wheelbase[key] = float(value); i += 2
        elif args[i] == "--head":
            key, value = args[i + 1].split("="); head[key] = [float(v) for v in value.split(",")]; i += 2
        else:
            files.append(args[i]); i += 1
    return out, files, renders, wheelbase, head


def triangles(meshes, owners=None):
    """Every triangle in the glTF frame: corners (n,3,3), material/object name per triangle. With `owners` (a list)
    it also gets, per mesh, (object, polygon index of each triangle) for blender/split_steering.py."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    corners, names = [], []
    for ob in meshes:
        evaluated = ob.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        n = len(mesh.loop_triangles)
        if n == 0:
            evaluated.to_mesh_clear()
            continue
        co = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
        mesh.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        m = np.array(ob.matrix_world, dtype=np.float64)
        co = co @ m[:3, :3].T + m[:3, 3]
        # Blender Z arriba -> glTF Y arriba: (x, y, z) -> (x, z, -y)
        co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], axis=1)
        tri = np.empty(n * 3, dtype=np.int64)
        mesh.loop_triangles.foreach_get("vertices", tri)
        mat = np.empty(n, dtype=np.int64)
        mesh.loop_triangles.foreach_get("material_index", mat)
        slots = [(s.material.name if s.material else "") for s in ob.material_slots] or [""]
        corners.append(co[tri.reshape(-1, 3)])
        names.extend(f"{slots[min(k, len(slots) - 1)]}|{ob.name}" for k in mat)
        if owners is not None:
            poly = np.empty(n, dtype=np.int64)
            mesh.loop_triangles.foreach_get("polygon_index", poly)
            owners.append((ob, poly))
        evaluated.to_mesh_clear()
    return np.concatenate(corners), np.array(names)


def frame_of(c):
    centre = c.mean(axis=1)
    cross = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
    area = np.linalg.norm(cross, axis=1) / 2
    normal = cross / np.maximum(area[:, None] * 2, 1e-12)
    return centre, area, normal


def compact(points, weights, radius, rounds=4):
    """Points within `radius` of the weighted median, iterated (drops stray far triangles)."""
    keep = np.ones(len(points), dtype=bool)
    for _ in range(rounds):
        if keep.sum() == 0:
            break
        med = np.array([weighted_median(points[keep, k], weights[keep]) for k in range(3)])
        keep = np.linalg.norm(points - med, axis=1) < radius
    return keep


def weighted_median(values, weights):
    order = np.argsort(values)
    cum = np.cumsum(weights[order])
    return values[order][np.searchsorted(cum, cum[-1] / 2)]


# Triangles that count for the facing of a wheel: those looking fore or aft at least this much (cos 45.6 deg).
FACE_MIN_Z = 0.7


def plane_of(c, area, normal, keep):
    """Centre, facing normal (towards +Z, the driver), in-plane up and size of a cluster of triangles."""
    pts = c[keep].reshape(-1, 3)
    lo, hi = np.percentile(pts, 2, axis=0), np.percentile(pts, 98, axis=0)
    centre = (lo + hi) / 2
    # Facing: area-weighted mean of the triangle normals facing back (the driver's side), else PCA.
    n = normal[keep]
    a = area[keep]
    sign = np.where(n[:, 2] >= 0, 1.0, -1.0)
    mean = (n * sign[:, None] * a[:, None]).sum(axis=0)
    w = pts - pts.mean(axis=0)
    _, vecs = np.linalg.eigh(w.T @ w)
    pca = vecs[:, 0]
    if pca[2] < 0:
        pca = -pca
    # The plate's own faces: only the triangles that look fore or aft (|n_z| >= FACE_MIN_Z). The tops and
    # bottoms of the rim, the grips and the paddles look up or down with a sign that depends on a tiny z: in
    # the plain mean they tilted six wheels by -11 to -37 deg that their side sections show upright.
    fore_aft = np.abs(n[:, 2]) >= FACE_MIN_Z
    faces = (n[fore_aft] * sign[fore_aft, None] * a[fore_aft, None]).sum(axis=0)
    if np.linalg.norm(faces) > 1e-9:
        facing = faces / np.linalg.norm(faces)
    else:
        facing = mean / np.linalg.norm(mean) if np.linalg.norm(mean) > 1e-9 else pca
    # A steering wheel faces the driver square on the car's centre plane (no yaw: the cars are symmetric),
    # tilted back within TILT_RANGE; a cluster's stray normals (grips, paddles) only move the tilt.
    tilt = math.degrees(math.atan2(facing[1], max(1e-6, facing[2]))) if facing[2] > 0.2 else 15.0
    tilt = math.radians(min(TILT_RANGE[1], max(TILT_RANGE[0], tilt)))
    facing = np.array([0.0, math.sin(tilt), math.cos(tilt)])
    up = np.array([0.0, 1.0, 0.0]) - facing * facing[1]
    up = up / np.linalg.norm(up)
    side = np.cross(up, facing)
    rel = pts - centre
    width = float(np.ptp(np.clip(rel @ side, -0.25, 0.25)))
    height = float(np.ptp(np.clip(rel @ up, -0.25, 0.25)))
    depth = float(np.percentile(rel @ facing, 98))
    return centre, facing, up, width, height, depth


def loose_parts(corners):
    """Connected pieces of a triangle soup (vertices welded at 0.1 mm): one label per triangle."""
    pts = corners.reshape(-1, 3)
    _, vid = np.unique(np.round(pts / 1e-4).astype(np.int64), axis=0, return_inverse=True)
    vid = vid.reshape(-1, 3)
    labels = np.arange(vid.max() + 1)
    while True:
        tri_min = labels[vid].min(axis=1)
        new = labels.copy()
        for k in range(3):
            np.minimum.at(new, vid[:, k], tri_min)
        new = new[new]
        new = new[new]
        if np.array_equal(new, labels):
            break
        labels = new
    return labels[vid[:, 0]]


# Shape of a steering-wheel rim as a loose piece: width (x), height (y), depth (z) in metres.
RIM_WIDTH = (0.16, 0.39)
RIM_HEIGHT = (0.06, 0.34)
RIM_DEPTH = 0.25
RIM_MIN_DEPTH = 0.008
RIM_FACING = 0.45
# Height over width of a rim (a strip of the cockpit edge is much flatter).
RIM_ASPECT = 0.4
# A named cluster narrower than this is only part of the wheel (its screen, its hub or a dashboard): the
# geometric rim around it is preferred when there is one.
NAMED_MIN_WIDTH = 0.2
# Facing of the wheel: tilted from the vertical between these angles (deg; positive = top towards the nose, the
# face looking up at the driver; negative = top towards the driver). -30: the 2026-11-29 review measured -14 to
# -25 deg on six cars (1997 Benetton, 2005 and 2018 Renault, 2021 and 2025 Red Bull, 2023 Mercedes) that the old
# -10 clamped; no car measures below -30.
TILT_RANGE = (-30.0, 45.0)
# A screen material is taken as the wheel's screen only with a plausible size (m): wider than tall.
LCD_WIDTH = (0.04, 0.17)
LCD_HEIGHT = (0.012, 0.09)
# Prior for the geometric search: the wheel sits this far ahead of / below the procedural head (from the
# models found by name; only used to rank candidates).
PRIOR_AHEAD, PRIOR_BELOW = 0.55, 0.12


def geometry_wheel(c, inbox, head_z, head_y, area, normal, rim_out=None, target=None):
    """The loose pieces that make a steering wheel: a centred rim-shaped piece in the cockpit and the small
    pieces inside its box (buttons, grips, screen). None when no piece looks like a rim. With `rim_out` (a list)
    it also gets the rim piece alone (blender/split_steering.py takes the wheel's depth from it). With `target` (the
    centre of what the model names as its wheel) the rim is the candidate nearest to it, not to the prior: the
    1997 Williams names only its hub (WILWCENTER, WHEELBACKSIDE) and its rim WILLHANDLES sits around it, 7 cm
    nearer the driver than the FW16_DASH panel that the prior picked."""
    idx = np.where(inbox)[0]
    if len(idx) == 0:
        return None
    labels = loose_parts(c[idx])
    order = np.argsort(labels)
    sorted_labels = labels[order]
    cuts = np.flatnonzero(np.diff(sorted_labels)) + 1
    groups = np.split(order, cuts)
    boxes = []
    for g in groups:
        pts = c[idx[g]].reshape(-1, 3)
        boxes.append((pts.min(axis=0), pts.max(axis=0)))
    best, best_score = None, 1e9
    for k, (lo, hi) in enumerate(boxes):
        size = hi - lo
        mid = (lo + hi) / 2
        # A wheel faces the driver: most of its area looks fore or aft, not up (a cockpit-edge panel does).
        g = idx[groups[k]]
        if (np.abs(normal[g, 2]) * area[g]).sum() < RIM_FACING * area[g].sum():
            continue
        # A rim has some depth (a flat panel of the cockpit has none) and sits on the car's centreline.
        if not (RIM_WIDTH[0] <= size[0] <= RIM_WIDTH[1] and RIM_HEIGHT[0] <= size[1] <= RIM_HEIGHT[1] and RIM_MIN_DEPTH <= size[2] <= RIM_DEPTH):
            continue
        if abs(mid[0]) > 0.06 or size[1] < RIM_ASPECT * size[0]:
            continue
        if not (head_z - 1.05 < mid[2] < head_z - 0.15 and head_y - 0.45 < mid[1] < head_y + 0.05):
            continue
        if target is not None:
            score = float(np.linalg.norm(mid - target))
        else:
            score = abs(mid[2] - (head_z - PRIOR_AHEAD)) + abs(mid[1] - (head_y - PRIOR_BELOW))
        if score < best_score:
            best, best_score = k, score
    if best is None:
        return None
    lo, hi = boxes[best]
    pad = 0.03
    if rim_out is not None:
        rim_only = np.zeros(len(c), dtype=bool)
        rim_only[idx[groups[best]]] = True
        rim_out.append(rim_only)
    keep = np.zeros(len(c), dtype=bool)
    for (blo, bhi), g in zip(boxes, groups):
        mid = (blo + bhi) / 2
        if np.all(bhi - blo < 0.42) and np.all(mid > lo - pad) and np.all(mid < hi + pad):
            keep[idx[g]] = True
    return keep


def measure(path, wheelbase, head):
    result, near, c, _ = measure_mask(path, wheelbase, head)
    return result, near, c


def measure_mask(path, wheelbase, head, owners=None, rim_out=None):
    """measure() plus the wheel's triangles (a boolean mask over `c`, None without a wheel): what
    blender/split_steering.py separates into the steering_wheel node. `owners` as in triangles(). With `rim_out`
    (a list) it also gets the rim alone: the rim piece of a geometric search, or the named cluster."""
    rims = []
    meshes = import_glb(path)
    c, names = triangles(meshes, owners)
    centre, area, normal = frame_of(c)
    wb = wheelbase
    inbox = (np.abs(centre[:, 0]) < COCKPIT_HALF_X) & (centre[:, 1] > 0.2) & (centre[:, 1] < 1.1) & (centre[:, 2] > -wb + 0.2) & (centre[:, 2] < -0.3)
    named = np.array([bool(NAME.search(s)) and not NOT_NAME.search(s.split("|")[0]) for s in names])
    head_z = -(wb / 2 + head[0])
    head_y = head[1]
    result = {"triangles": int(len(c))}
    pick = inbox & named
    # Named triangles must sit ahead of the seat back: in front of the procedural head + 0.15 m.
    pick &= centre[:, 2] < head_z + 0.15
    method = None
    screen_pool = np.zeros(len(c), dtype=bool)
    if area[pick].sum() > 1e-4:
        keep = np.zeros(len(c), dtype=bool)
        idx = np.where(pick)[0]
        sub = compact(centre[idx], area[idx], 0.22)
        keep[idx[sub]] = True
        if area[keep].sum() > 5e-4:
            method = "names"
            result["materials"] = sorted(set(s.split("|")[0] for s in names[keep]))[:12]
            pts = c[keep].reshape(-1, 3)
            named_width = float(np.percentile(pts[:, 0], 98) - np.percentile(pts[:, 0], 2))
            if named_width < NAMED_MIN_WIDTH:
                # Only part of the wheel by name: the rim the geometry finds around it, if near enough.
                named_mid = pts.mean(axis=0)
                # Only the model's screen by name (1994 Ferrari, INT_LCD): the rim nearest to a dashboard screen is
                # a dashboard panel, so the prior ranks the candidates as before.
                screen_only = all(SCREEN.search(n.split("|")[0]) for n in names[keep])
                rim = geometry_wheel(c, inbox, head_z, head_y, area, normal, rims, target=None if screen_only else named_mid)
                if rim is not None:
                    rim_mid = c[rim].reshape(-1, 3).mean(axis=0)
                    if np.linalg.norm(rim_mid - named_mid) < 0.2:
                        lo, hi = np.percentile(pts, 2, axis=0), np.percentile(pts, 98, axis=0)
                        result["named"] = {"centre": [round(float(v), 4) for v in (lo + hi) / 2], "heightM": round(float(hi[1] - lo[1]), 3)}
                        screen_pool = keep | rim
                        keep = rim
                        method = "names+geometry"
                        result["materials"] = sorted(set(s.split("|")[0] for s in names[keep]))[:12]
                if method == "names" and all(SCREEN.search(s.split("|")[0]) for s in names[keep]):
                    # Only the model's screen by name and no rim around it (1994 Ferrari, INT_LCD): the screen is
                    # not the rim, so its size is never reported as rimM.
                    method = "lcd"
    if method is None:
        keep = geometry_wheel(c, inbox, head_z, head_y, area, normal, rims)
        if keep is not None:
            method = "geometry"
            result["materials"] = sorted(set(s.split("|")[0] for s in names[keep]))[:12]
    if method is None:
        behind = inbox & named & (centre[:, 2] >= head_z + 0.15)
        if area[behind].sum() > 5e-4:
            reason = "volante con nombre detrás de la cabeza del piloto: modelo con el morro a +Z o cabina desplazada"
        else:
            reason = "sin volante reconocible en la cabina (ni por nombre ni por geometría)"
        result.update({"method": "none", "reason": reason})
        return result, None, c, None
    ctr, facing, up, width, height, depth = plane_of(c, area, normal, keep)
    along = (c[keep].reshape(-1, 3) - ctr) @ facing
    result.update({
        "method": method,
        "centre": [round(float(v), 4) for v in ctr],
        "normal": [round(float(v), 4) for v in facing],
        "up": [round(float(v), 4) for v in up],
        # The wheel's extent along its normal from the centre: [back, face] (the face is the driver's side).
        "slabM": [round(float(np.percentile(along, 2)), 4), round(float(np.percentile(along, 98)), 4)],
        "areaM2": round(float(area[keep].sum()), 4),
    })
    if method != "lcd":
        result["rimM"] = [round(width, 3), round(height, 3)]
    else:
        # The screen's own outline stands in for the rim only to accept it as the screen below.
        width, height = width + 0.02, height + 0.02
    screen = (keep | screen_pool) & np.array([bool(SCREEN.search(s.split("|")[0])) for s in names])
    if area[screen].sum() > 2e-4:
        pts = c[screen].reshape(-1, 3)
        lo, hi = np.percentile(pts, 2, axis=0), np.percentile(pts, 98, axis=0)
        side = np.cross(up, facing)
        mid = (lo + hi) / 2
        rel = pts - mid
        off = mid - ctr
        # Only a screen on the wheel itself (not a dashboard display behind it): inside the rim's outline and
        # within a few centimetres of its plane.
        on_wheel = abs(off @ side) <= width / 2 + 0.01 and abs(off @ up) <= height / 2 + 0.01 and abs(off @ facing) <= 0.06
        lcd = {
            "centre": [round(float(v), 4) for v in mid],
            "sizeM": [round(float(np.ptp(rel @ side)), 3), round(float(np.ptp(rel @ up)), 3)],
        }
        w, h = lcd["sizeM"]
        plausible = LCD_WIDTH[0] <= w <= LCD_WIDTH[1] and LCD_HEIGHT[0] <= h <= LCD_HEIGHT[1] and w >= h
        if on_wheel and plausible:
            result["lcd"] = lcd
        else:
            result["lcdOffWheel"] = lcd
    near = np.all(np.abs(centre - ctr) < 0.45, axis=1)
    if rim_out is not None:
        # The rim alone: the geometric rim piece when the method used one (the last search run), else the names.
        rim_out.append(rims[-1] if method in ("geometry", "names+geometry") and rims else keep)
    return result, c[near], c, keep


# ------------------------------------------------------------------ renders

def gl_to_bl(p):
    return Vector((p[0], -p[2], p[1]))


def marker(name, at, colour, radius=0.012):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=gl_to_bl(at), segments=12, ring_count=8)
    ob = bpy.context.active_object
    ob.name = name
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*colour, 1.0)
    ob.data.materials.append(mat)
    return ob


def plate(name, at, normal, up, size, colour):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    n = gl_to_bl(normal).normalized()
    u = gl_to_bl(up).normalized()
    s = u.cross(n)
    from mathutils import Matrix
    rot = Matrix((s, u, n)).transposed().to_4x4()
    ob.matrix_world = Matrix.Translation(gl_to_bl(at)) @ rot @ Matrix.Diagonal((size[0], size[1], 1, 1))
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*colour, 1.0)
    ob.data.materials.append(mat)


def look_camera(eye, target, lens_deg, ortho=None, clip=None, clip_end=50):
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = gl_to_bl(eye)
    direction = gl_to_bl(target) - gl_to_bl(eye)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if ortho:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho
    else:
        cam_data.angle = math.radians(lens_deg)
    cam_data.clip_start = clip if clip else 0.01
    cam_data.clip_end = clip_end
    bpy.context.scene.camera = cam
    return cam


def render(target, size=(480, 360)):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = target
    bpy.ops.render.render(write_still=True)


SIDE_ORTHO = 1.4
# Where on the rim the screen goes when the model has no screen material: this share of the rim height above
# the centre (the same default as data/balance/cameras.json wheelDisplay.onRim.topShare; only for the probe).
TOP_SHARE = 0.22
PROBE_BACK_M = 0.3


def ray_hit(origin, direction, tris):
    """Nearest hit distance of a ray on a triangle soup (Möller-Trumbore), or None."""
    if len(tris) == 0:
        return None
    v0, e1, e2 = tris[:, 0], tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    p = np.cross(direction, e2)
    det = (e1 * p).sum(axis=1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    s = origin - v0
    u = (s * p).sum(axis=1) * inv
    q = np.cross(s, e1)
    v = (q * direction).sum(axis=1) * inv
    t = (e2 * q).sum(axis=1) * inv
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
    return float(t[hit].min()) if hit.any() else None


# Where to look for the wheel's surface for the screen, as shares of the rim height above its centre: the top
# of the hub first, lower when the rim is open there (a round wheel with spokes), the centre last.
PROBE_SHARES = (TOP_SHARE, 0.12, 0.0)


SLAB_MARGIN_M = 0.03
# A hit up to this far in front of the named slab (towards the driver) is still the wheel: the face of a wheel
# whose name only covers its back plate (the 1997 McLaren's WHEELBACK). Mesh in front of a wheel's top centre
# that close can only be the wheel itself.
FRONT_MARGIN_M = 0.08


def surface_point(result, near_tris):
    """The wheel's surface seen from the driver at the screen spot: a ray from behind along -normal on everything
    near the wheel, kept only when the hit lies in the wheel's own slab (between its back and its face, plus
    SLAB_MARGIN_M behind and FRONT_MARGIN_M in front): a ray through an open rim that lands on the dashboard behind, or on the cockpit edge in front, is
    refused and the next spot down is tried."""
    normal = np.array(result["normal"])
    up = np.array(result["up"])
    centre = np.array(result["centre"])
    back, face = result["slabM"]
    aims = [np.array(result["lcd"]["centre"])] if result.get("lcd") else []
    # The part the model names as its wheel (hub, plate) inside a rim found by geometry: its top first.
    named = result.get("named")
    if named:
        aims += [np.array(named["centre"]) + up * named["heightM"] * share for share in PROBE_SHARES]
    if result.get("rimM"):
        aims += [centre + up * result["rimM"][1] * share for share in PROBE_SHARES]
    else:
        aims.append(centre)
    for aim in aims:
        origin = aim + normal * PROBE_BACK_M
        t = ray_hit(origin, -normal, near_tris)
        if t is None:
            continue
        hit = origin - normal * t
        depth = float((hit - centre) @ normal)
        if back - SLAB_MARGIN_M <= depth <= face + FRONT_MARGIN_M:
            return [round(float(v), 4) for v in hit], True
    # Nothing of the wheel there: the top spot on the face plane.
    return [round(float(v), 4) for v in aims[0] + normal * (face - float((aims[0] - centre) @ normal))], False


def eye_of(result, behind=None):
    """The driver's eye of a measured car in the GLB frame: `behind` (EYE[0] by default) behind and EYE[1] above
    the wheel's centre, on its side line (three/assets/steering.js driverEyeOf)."""
    if not EYE or not result.get("centre"):
        return None
    x, y, z = result["centre"]
    return [x, y + EYE[1], z + (EYE[0] if behind is None else behind)]


# A cockpit shorter than driverEye.fromWheel.behindM puts the eye in the seat back or the headrest (the 2002
# Minardi's: 0.53 m behind its wheel): the eye then moves towards the wheel in EYE_STEP_M steps, at most
# EYE_MAX_FORWARD_M, until it sees the screen and most rays ahead and up leave the car (EYE_OPEN_SHARE), and the
# car carries its own `eyeBehindM`.
EYE_STEP_M = 0.02
EYE_MAX_FORWARD_M = 0.24
EYE_OPEN_SHARE = 0.9


def eye_in_open(result, all_tris):
    """The eye's distance behind the wheel: EYE[0], or the first spot towards the wheel from which the driver sees
    the screen with the cockpit open above (None: the default spot is fine, or no spot up to EYE_MAX_FORWARD_M is)."""
    def fine(behind):
        eye = eye_of(result, behind)
        _, open_share = eye_check(eye, all_tris)
        hit, reach = first_hit(eye, result["screen"]["centre"], all_tris)
        return open_share >= EYE_OPEN_SHARE and (hit is None or hit > reach - 0.03)
    if fine(EYE[0]):
        return None
    steps = int(round(EYE_MAX_FORWARD_M / EYE_STEP_M))
    for k in range(1, steps + 1):
        behind = round(EYE[0] - k * EYE_STEP_M, 3)
        if fine(behind):
            return behind
    return None


def eye_rays():
    dirs = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if dx or dy or dz:
                    v = np.array([dx, dy, dz], dtype=np.float64)
                    dirs.append(v / np.linalg.norm(v))
    return dirs


def eye_check(eye, tris):
    """Clearance of the eye to the mesh (nearest hit over 26 rays) and the share of the rays ahead and up
    (towards the nose, -Z, and the sky) that leave the car without hitting it within 3 m."""
    origin = np.array(eye, dtype=np.float64)
    near = tris[np.min(np.linalg.norm(tris - origin, axis=2), axis=1) < 3.5]
    clear, open_up, up_rays = 9.0, 0, 0
    for d in eye_rays():
        t = ray_hit(origin, d, near)
        if t is not None:
            clear = min(clear, t)
        if d[1] > 0 and d[2] <= 0:
            up_rays += 1
            open_up += 1 if (t is None or t > 3.0) else 0
    return round(float(clear), 3), round(open_up / max(1, up_rays), 2)


def first_hit(origin, target, tris):
    """The first triangle on the ray from origin towards target (its distance or None), and the target's distance."""
    origin = np.array(origin, dtype=np.float64)
    d = np.array(target, dtype=np.float64) - origin
    length = float(np.linalg.norm(d))
    return ray_hit(origin, d / length, tris), length


def plate_of(result, plate):
    """The screen as three/assets/steering.js wheelScreenPose places it: centre, normal, up, size."""
    lift, share = ON_RIM
    normal = np.array(result["normal"])
    centre = np.array(result["screen"]["centre"]) + normal * lift
    aspect = plate[0] / plate[1]
    lcd = (result.get("lcd") or {}).get("sizeM")
    width = min(lcd[0], lcd[1] * aspect) if lcd else min(plate[0], result["rimM"][0] * share)
    return centre, normal, np.array(result["up"]), (width, width / aspect)


# Without an eye: mesh in front of the screen (towards the driver, along its normal) closer than this covers it.
OCCLUDE_REACH_M = 0.08


def screen_occluded(result, plate, tris, eye=None):
    """Share of a 5x3 grid on the screen that the mesh covers or cuts: seen from the driver's eye (a ray from the
    eye that hits the mesh before reaching the grid point), or without an eye, mesh in front of the point along the
    screen's normal within OCCLUDE_REACH_M."""
    centre, normal, up, size = plate_of(result, plate)
    side = np.cross(up, normal)
    covered = 0
    points = [(i / 4 - 0.5, j / 2 - 0.5) for i in range(5) for j in range(3)]
    for u, v in points:
        at = centre + side * u * size[0] * 0.96 + up * v * size[1] * 0.96
        if eye is not None:
            t, reach = first_hit(eye, at, tris)
            covered += 1 if (t is not None and t < reach - 1e-3) else 0
        else:
            t = ray_hit(at + normal * 1e-4, normal, tris)
            covered += 1 if (t is not None and t < OCCLUDE_REACH_M) else 0
    return round(covered / len(points), 2)


def draw(result, renders, key, wb, head, visor_rig):
    head_z = -(wb / 2 + head[0])
    ahead, up_m, aim_ahead, aim_up, hfov = visor_rig
    visor_head = [0.0, head[1] + up_m, head_z - ahead]
    visor = result.get("eye") or visor_head
    old = [0.0, head[1] - 0.06, head_z - 0.5]
    points = {"visor": visor, "visorHead": visor_head, "old": old}
    # The screen where the single global offset put it (cameras.json wheelDisplay.assetOffset), in yellow.
    plate("old", old, [0.0, 0.34, 0.94], [0.0, 0.94, -0.34], (0.1, 0.05), (1.0, 0.85, 0.0))
    if result.get("centre"):
        if result.get("_plate"):
            at, _, _, size = plate_of(result, result["_plate"])
        else:
            at = np.array(result["screen"]["centre"]) + np.array(result["normal"]) * 0.006
            size = (result.get("lcd") or {}).get("sizeM") or (0.1, 0.05)
        plate("display", at, result["normal"], result["up"], size, (0.0, 1.0, 0.2))
        up = np.array(result["up"])
        points.update({"centre": result["centre"], "display": [float(v) for v in at],
                       "displayTop": [float(v) for v in at + up * size[1] / 2],
                       "displayBottom": [float(v) for v in at - up * size[1] / 2]})
        target = result["centre"]
        eye = [0.0, result["centre"][1] + 0.2, result["centre"][2] + 0.55]
    else:
        target = [0.0, head[1] - 0.1, head_z - 0.5]
        eye = visor
    # Eye view from just behind the wheel (where a driver's eyes are), the screen plate in green.
    old_plate = bpy.data.objects["old"]
    old_plate.hide_render = True
    look_camera(eye, target, 75, clip=0.04)
    render(os.path.join(renders, f"{key}.eye.png"))
    old_plate.hide_render = False
    mid = [0.0, (target[1] + visor[1]) / 2, (target[2] + visor[2]) / 2]
    # Section of the cockpit seen from the right: only |x| < 0.2 m (clip planes of an ortho camera).
    look_camera([3.0, mid[1], mid[2]], mid, 0, ortho=SIDE_ORTHO, clip=3.0 - 0.2, clip_end=3.0 + 0.2)
    render(os.path.join(renders, f"{key}.side.png"))
    if result.get("centre"):
        # Close section through the wheel's centre (2 cm either side), seen from the right: its tilt and the
        # screen (green) on its face.
        c = result["centre"]
        look_camera([c[0] + 3.0, c[1], c[2]], c, 0, ortho=0.45, clip=3.0 - 0.02, clip_end=3.0 + 0.02)
        render(os.path.join(renders, f"{key}.wheel.png"), (360, 360))
    # The game's Visor onboard (cameras.json onboard visor) as it frames this GLB, 16:9: its aim is on the road
    # aim_ahead metres ahead of the car's middle (three/cameras.js anchor "road"). From the measured eye when
    # there is one (.visor.png), and from the procedural head as before (.visorHead.png).
    shots = [(visor, "visor")] + ([(visor_head, "visorHead")] if result.get("eye") else [])
    for at, name in shots:
        # The old screen (yellow) only in the shot from the procedural head it belonged to.
        old_plate.hide_render = name == "visor" and bool(result.get("eye"))
        cam = look_camera(at, [0.0, aim_up, -wb / 2 - aim_ahead], hfov, clip=0.05)
        cam.data.sensor_fit = "HORIZONTAL"
        render(os.path.join(renders, f"{key}.{name}.png"), (480, 270))
    result["_side"] = {"mid": mid, "ortho": SIDE_ORTHO, "points": points}


def main():
    out, files, renders, wheelbases, heads = parse()
    results = {}
    for path in files:
        key = os.path.basename(path).split(".")[0]
        wb = wheelbases.get(key, 3.2)
        head = heads.get(key, [0.15, 0.7])
        try:
            result, wheel_tris, all_tris = measure(path, wb, head)
        except Exception as error:  # noqa: BLE001
            result, all_tris = {"method": "none", "reason": f"error: {error}"}, None
        if result.get("centre"):
            point, hit = surface_point(result, wheel_tris)
            result["screen"] = {"centre": point, "onSurface": hit}
            behind = eye_in_open(result, all_tris) if EYE else None
            if behind is not None:
                result["eyeBehindM"] = behind
            eye = eye_of(result, behind)
            if eye is not None:
                result["eye"] = [round(float(v), 4) for v in eye]
                result["eyeClearM"], result["eyeOpenShare"] = eye_check(eye, all_tris)
                aim = [0.0, VISOR[3], -wb / 2 - VISOR[2]]
                road_hit, _ = first_hit(eye, aim, all_tris)
                result["eyeSeesRoad"] = road_hit is None or road_hit > 3.0
                screen_hit, reach = first_hit(eye, result["screen"]["centre"], all_tris)
                result["eyeSeesScreen"] = screen_hit is None or screen_hit > reach - 0.03
            plate_size = PLATES.get(key)
            if ON_RIM and plate_size:
                result["_plate"] = plate_size
                result["screenOccluded"] = screen_occluded(result, plate_size, all_tris, result.get("eye"))
        results[key] = result
        log(key, result.get("method"), result.get("centre"), result.get("rimM"), "lcd" if result.get("lcd") else "", result.get("eyeClearM"), result.get("eyeOpenShare"), result.get("eyeSeesRoad"), result.get("eyeSeesScreen"), result.get("screenOccluded"))
        if renders:
            os.makedirs(renders, exist_ok=True)
            try:
                draw(result, renders, key, wb, head, VISOR)
            except Exception as error:  # noqa: BLE001
                log("render", key, error)
    write_json(out, results)


if __name__ == "__main__":
    main()
