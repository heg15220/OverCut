"""Volante de cada coche normalizado (RF-3D-05, CAM-C4 VIEW-15; ADR-001).

Uso:
  blender -b --python find_steering.py -- <salida.json> <coche.lod0.glb> [<coche.lod0.glb> ...]
      [--renders <carpeta>] [--wheelbase <id>=<m> ...] [--head <id>=<adelante>,<alto> ...]
      [--visor <adelante>,<alto>,<mira adelante>,<mira alto>,<campo horizontal>]

Busca el volante en el marco del GLB normalizado (metros, Y arriba, morro a -Z, origen en el eje trasero a nivel
del suelo; el mismo que `metrics.wheelHubs`) y escribe, por coche:

  centre   centro del aro [x, y, z]
  normal   dirección hacia la que mira la cara del volante (hacia el piloto: +Z, sin guiñada, inclinada hacia
           arriba entre -10° y 45°)
  up       eje "arriba" en el plano del volante
  rimM     [ancho, alto] del aro; slabM [atrás, cara] su fondo a lo largo de la normal desde el centro
  lcd      centro y tamaño de la pantalla del modelo, si tiene un material de pantalla de tamaño creíble en el aro
  screen   { centre, onSurface }: dónde va la pantalla, en la superficie del volante arriba en el centro
  method   "names", "names+geometry", "geometry" o "none" (sin volante encontrado: motivo en `reason`)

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

# "wheel" alone also names steering wheels (RB06WHEEL, Wheel1Mtl, FERRARIWHEEL...): the road wheels never reach
# the cockpit box, so a material of theirs cannot be picked there.
NAME = re.compile(r"steer|wheel|stwhl|volante|(^|[^a-z])sw($|[^a-z])|sw_|_sw|lcd|display", re.I)
NOT_NAME = re.compile(r"hub|blur|nut|(^|_)rim|cover|windlet|screw|tyre|tire|laptop", re.I)
SCREEN = re.compile(r"lcd|display", re.I)

COCKPIT_HALF_X = 0.30
# Visor onboard for the renders: ahead and up from the head, aim ahead and height, horizontal FOV (deg).
# build_assets.py passes data/balance/cameras.json onboard "visor"; these are only the defaults.
VISOR = [0.08, 0.02, 30.0, 0.55, 114.19]


def parse():
    args = script_args()
    out, files, renders, wheelbase, head = args[0], [], None, {}, {}
    global VISOR
    i = 1
    while i < len(args):
        if args[i] == "--renders":
            renders = args[i + 1]; i += 2
        elif args[i] == "--visor":
            VISOR = [float(v) for v in args[i + 1].split(",")]; i += 2
        elif args[i] == "--wheelbase":
            key, value = args[i + 1].split("="); wheelbase[key] = float(value); i += 2
        elif args[i] == "--head":
            key, value = args[i + 1].split("="); head[key] = [float(v) for v in value.split(",")]; i += 2
        else:
            files.append(args[i]); i += 1
    return out, files, renders, wheelbase, head


def triangles(meshes):
    """Every triangle in the glTF frame: corners (n,3,3), material/object name per triangle."""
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
# Facing of the wheel: tilted back (top towards the nose) between these angles from the vertical (deg).
TILT_RANGE = (-10.0, 45.0)
# A screen material is taken as the wheel's screen only with a plausible size (m): wider than tall.
LCD_WIDTH = (0.04, 0.17)
LCD_HEIGHT = (0.012, 0.09)
# Prior for the geometric search: the wheel sits this far ahead of / below the procedural head (from the
# models found by name; only used to rank candidates).
PRIOR_AHEAD, PRIOR_BELOW = 0.55, 0.12


def geometry_wheel(c, inbox, head_z, head_y, area, normal):
    """The loose pieces that make a steering wheel: a centred rim-shaped piece in the cockpit and the small
    pieces inside its box (buttons, grips, screen). None when no piece looks like a rim."""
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
        score = abs(mid[2] - (head_z - PRIOR_AHEAD)) + abs(mid[1] - (head_y - PRIOR_BELOW))
        if score < best_score:
            best, best_score = k, score
    if best is None:
        return None
    lo, hi = boxes[best]
    pad = 0.03
    keep = np.zeros(len(c), dtype=bool)
    for (blo, bhi), g in zip(boxes, groups):
        mid = (blo + bhi) / 2
        if np.all(bhi - blo < 0.42) and np.all(mid > lo - pad) and np.all(mid < hi + pad):
            keep[idx[g]] = True
    return keep


def measure(path, wheelbase, head):
    meshes = import_glb(path)
    c, names = triangles(meshes)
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
                rim = geometry_wheel(c, inbox, head_z, head_y, area, normal)
                if rim is not None:
                    named_mid = pts.mean(axis=0)
                    rim_mid = c[rim].reshape(-1, 3).mean(axis=0)
                    if np.linalg.norm(rim_mid - named_mid) < 0.2:
                        lo, hi = np.percentile(pts, 2, axis=0), np.percentile(pts, 98, axis=0)
                        result["named"] = {"centre": [round(float(v), 4) for v in (lo + hi) / 2], "heightM": round(float(hi[1] - lo[1]), 3)}
                        screen_pool = keep | rim
                        keep = rim
                        method = "names+geometry"
                        result["materials"] = sorted(set(s.split("|")[0] for s in names[keep]))[:12]
    if method is None:
        keep = geometry_wheel(c, inbox, head_z, head_y, area, normal)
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
        return result, None
    ctr, facing, up, width, height, depth = plane_of(c, area, normal, keep)
    along = (c[keep].reshape(-1, 3) - ctr) @ facing
    result.update({
        "method": method,
        "centre": [round(float(v), 4) for v in ctr],
        "normal": [round(float(v), 4) for v in facing],
        "up": [round(float(v), 4) for v in up],
        "rimM": [round(width, 3), round(height, 3)],
        # The wheel's extent along its normal from the centre: [back, face] (the face is the driver's side).
        "slabM": [round(float(np.percentile(along, 2)), 4), round(float(np.percentile(along, 98)), 4)],
        "areaM2": round(float(area[keep].sum()), 4),
    })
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
    return result, c[near]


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


def surface_point(result, near_tris):
    """The wheel's surface seen from the driver at the screen spot: a ray from behind along -normal on everything
    near the wheel, kept only when the hit lies in the wheel's own slab (between its back and its face, plus a
    margin): a ray through an open rim that lands on the dashboard behind, or on the cockpit edge in front, is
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
    aims += [centre + up * result["rimM"][1] * share for share in PROBE_SHARES]
    for aim in aims:
        origin = aim + normal * PROBE_BACK_M
        t = ray_hit(origin, -normal, near_tris)
        if t is None:
            continue
        hit = origin - normal * t
        depth = float((hit - centre) @ normal)
        if back - SLAB_MARGIN_M <= depth <= face + SLAB_MARGIN_M:
            return [round(float(v), 4) for v in hit], True
    # Nothing of the wheel there: the top spot on the face plane.
    return [round(float(v), 4) for v in aims[0] + normal * (face - float((aims[0] - centre) @ normal))], False


def draw(result, renders, key, wb, head, visor_rig):
    head_z = -(wb / 2 + head[0])
    ahead, up_m, aim_ahead, aim_up, hfov = visor_rig
    visor = [0.0, head[1] + up_m, head_z - ahead]
    old = [0.0, head[1] - 0.06, head_z - 0.5]
    points = {"visor": visor, "old": old}
    # The screen where the single global offset put it (cameras.json wheelDisplay.assetOffset), in yellow.
    plate("old", old, [0.0, 0.34, 0.94], [0.0, 0.94, -0.34], (0.1, 0.05), (1.0, 0.85, 0.0))
    if result.get("centre"):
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
    # The game's Visor onboard (cameras.json onboard visor) as it frames this GLB, 16:9.
    cam = look_camera(visor, [0.0, aim_up, head_z - aim_ahead], hfov, clip=0.05)
    cam.data.sensor_fit = "HORIZONTAL"
    render(os.path.join(renders, f"{key}.visor.png"), (480, 270))
    result["_side"] = {"mid": mid, "ortho": SIDE_ORTHO, "points": points}


def main():
    out, files, renders, wheelbases, heads = parse()
    results = {}
    for path in files:
        key = os.path.basename(path).split(".")[0]
        wb = wheelbases.get(key, 3.2)
        head = heads.get(key, [0.15, 0.7])
        try:
            result, wheel_tris = measure(path, wb, head)
        except Exception as error:  # noqa: BLE001
            result = {"method": "none", "reason": f"error: {error}"}
        if result.get("centre"):
            point, hit = surface_point(result, wheel_tris)
            result["screen"] = {"centre": point, "onSurface": hit}
        results[key] = result
        log(key, result.get("method"), result.get("centre"), result.get("rimM"), "lcd" if result.get("lcd") else "")
        if renders:
            os.makedirs(renders, exist_ok=True)
            try:
                draw(result, renders, key, wb, head, VISOR)
            except Exception as error:  # noqa: BLE001
                log("render", key, error)
    write_json(out, results)


if __name__ == "__main__":
    main()
