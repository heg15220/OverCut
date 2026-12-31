"""Poses del mecánico como cuaterniones locales por hueso (HUD-PIT §6.2, HP-5; RF-SIM-12, RF-3D-04, RNF-05, RNF-07).

Python puro (sin bpy): lo usa tools/assets/blender/build_crew_figure.py y build_crew_tools.py con las articulaciones medidas en la figura y
build_assets.py crew para escribir `poses` en data/balance/pit-crew.json. Así la tabla de poses es reproducible y se
puede comprobar sin Blender (tools/assets/test_pit_crew_poses.py).

Marco: el del GLB en three.js (glTF): X a la derecha de la figura, Y arriba, Z hacia atrás (la figura mira a -Z).
build_crew_figure.py deja cada hueso con la rotación de reposo identidad (solo traslación), así que el cuaternión local
de un hueso es su giro respecto al padre en ese mismo marco, y el runtime lo copia tal cual (`bone.quaternion`).

Una pose (assets.config.json `crew.poses.<rol>.<pose>`) se escribe por lo que se ve: la altura de las caderas o la rodilla que
apoya, dónde pisa cada pie, cuánto se inclina el tronco y dónde quedan las muñecas. `solve_pose` saca de ahí los giros con las
articulaciones medidas en la figura, así que los pies y la rodilla tocan el suelo por construcción. En el juego la vista
corrige los brazos para que las manos lleguen a la herramienta de ese coche (three/pitCrewBody.js).

`rootY`: lo que baja (negativo) la raíz respecto a la figura de pie.
"""

import math

BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R",
         "thigh.L", "thigh.R", "shin.L", "shin.R"]
PARENT = {"root": None, "pelvis": "root", "spine": "pelvis", "chest": "spine", "head": "chest",
          "upperArm.L": "chest", "upperArm.R": "chest", "foreArm.L": "upperArm.L", "foreArm.R": "upperArm.R",
          "hand.L": "foreArm.L", "hand.R": "foreArm.R", "thigh.L": "pelvis", "thigh.R": "pelvis", "shin.L": "thigh.L", "shin.R": "thigh.R"}

# Huesos que no salen en las poses: la vista apoya los pies y cierra los dedos (three/pitCrewBody.js).
EXTRA_BONES = [f"{bone}.{side}" for side in ("L", "R") for bone in ("foot", "fingersA", "fingersB", "thumb")]
EXTRA_PARENT = {f"{bone}.{side}": f"{parent}.{side}" for side in ("L", "R")
                for bone, parent in (("foot", "shin"), ("fingersA", "hand"), ("fingersB", "fingersA"), ("thumb", "hand"))}


def quat_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]


def quat_rotate(q, v):
    x, y, z, w = q
    vx, vy, vz = v
    # t = 2 q.xyz × v ; v' = v + w t + q.xyz × t
    tx, ty, tz = 2 * (y * vz - z * vy), 2 * (z * vx - x * vz), 2 * (x * vy - y * vx)
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]


def rounded(q, digits=5):
    out = [round(c, digits) for c in q]
    # Signo canónico (w >= 0) para que la misma rotación dé siempre el mismo JSON.
    if out[3] < 0:
        out = [-c for c in out]
    return [0.0 if c == 0 else c for c in out]


def sub(a, b):
    return [a[i] - b[i] for i in range(3)]


def add(a, b):
    return [a[i] + b[i] for i in range(3)]


def scale(a, k):
    return [c * k for c in a]


def dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def length(a):
    return math.sqrt(dot(a, a))


def unit(a):
    return scale(a, 1 / (length(a) or 1))


def conj(q):
    return [-q[0], -q[1], -q[2], q[3]]


def axis_quat(axis, deg):
    half = math.radians(deg) / 2
    return [*scale(axis, math.sin(half)), math.cos(half)]


def frame_quat(rest_dir, rest_side, new_dir, new_side):
    """Giro que lleva un hueso de (dirección, eje de bisagra) de reposo a los nuevos."""
    def basis(d, s):
        d = unit(d)
        s = unit(sub(s, scale(d, dot(s, d))))
        return [d, s, cross(d, s)]
    a, b = basis(rest_dir, rest_side), basis(new_dir, new_side)
    m = [[sum(b[k][r] * a[k][c] for k in range(3)) for c in range(3)] for r in range(3)]
    t = m[0][0] + m[1][1] + m[2][2]
    if t > 0:
        s = math.sqrt(t + 1) * 2
        return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]
    i = max(range(3), key=lambda k: m[k][k])
    j, k = (i + 1) % 3, (i + 2) % 3
    s = math.sqrt(m[i][i] - m[j][j] - m[k][k] + 1) * 2
    q = [0, 0, 0, (m[k][j] - m[j][k]) / s]
    q[i], q[j], q[k] = s / 4, (m[j][i] + m[i][j]) / s, (m[k][i] + m[i][k]) / s
    return q


def two_bone(start, target, l1, l2, pole):
    """Codo o rodilla de una cadena de dos huesos que va de `start` a `target` doblando hacia `pole`."""
    d = sub(target, start)
    reach = min(max(length(d), abs(l1 - l2) + 1e-4), (l1 + l2) * 0.999)
    along = unit(d)
    c = (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)
    side = unit(sub(pole, scale(along, dot(pole, along))))
    joint = add(start, add(scale(along, l1 * c), scale(side, l1 * math.sqrt(max(0, 1 - c * c)))))
    return joint, add(start, scale(along, reach))


def solve_pose(spec, joints, contact):
    """Una pose escrita por lo que toca el suelo y las manos -> cuaterniones locales de los 15 huesos y `rootY`.

    spec (assets.config.json crew.poses), en metros y grados, marco de la figura de pie en su puesto:
      lean  [pelvis, columna, pecho, cabeza]: inclinación hacia delante de cada tramo; turn: giro a la derecha de cada uno
      hip   altura de las caderas; con `kneel` la pone la rodilla apoyada
      feet  {L, R}: [derecha, delante, altura del tobillo sobre la de reposo]
      kneel {L | R: grados del muslo hacia delante}: esa rodilla toca el suelo y el pie queda detrás, de puntillas
      knees separación de las rodillas; hands {L, R}: [derecha, altura, delante] de la muñeca; elbows: [fuera, abajo]
    """
    rest = {bone: joints[bone]["head"] for bone in BONES}
    tail = {bone: joints[bone].get("tail") for bone in BONES}
    world = {"root": [0, 0, 0, 1]}
    quats = {bone: [0, 0, 0, 1] for bone in BONES}
    lean = spec.get("lean", [0, 0, 0, 0])
    turn = spec.get("turn", [0, 0, 0, 0])
    for k, bone in enumerate(("pelvis", "spine", "chest", "head")):
        quats[bone] = quat_mul(axis_quat([0, 1, 0], -turn[k]), axis_quat([1, 0, 0], -lean[k]))
        world[bone] = quat_mul(world[PARENT[bone]], quats[bone])
    legs = {}
    hip_y = spec.get("hip", rest["thigh.L"][1])
    kneel = spec.get("kneel", {})
    for side, deg in kneel.items():
        hip_y = contact["kneeM"] + length(sub(rest[f"shin.{side}"], rest[f"thigh.{side}"])) * math.cos(math.radians(deg))
    pelvis = [rest["pelvis"][0], hip_y + rest["pelvis"][1] - rest["thigh.L"][1], rest["pelvis"][2]]
    for side, s in (("L", -1), ("R", 1)):
        start = add(pelvis, quat_rotate(world["pelvis"], sub(rest[f"thigh.{side}"], rest["pelvis"])))
        l1, l2 = length(sub(rest[f"shin.{side}"], rest[f"thigh.{side}"])), length(sub(tail[f"shin.{side}"], rest[f"shin.{side}"]))
        if side in kneel:
            a = math.radians(kneel[side])
            knee = add(start, scale(unit([s * spec.get("knees", 0.1), -math.cos(a), -math.sin(a)]), l1))
            drop = knee[1] - contact["toeM"]
            foot = add(knee, [s * 0.02, -drop, math.sqrt(max(0.01, l2 * l2 - drop * drop - 0.0004))])
        else:
            x, ahead, *up = spec["feet"][side]
            foot = [x, tail[f"shin.{side}"][1] + (up[0] if up else 0), -ahead]
            knee, foot = two_bone(start, foot, l1, l2, unit([s * spec.get("knees", 0.1) * 4, 0.15, -1]))
        legs[side] = (start, knee, foot)
    for side, (start, knee, foot) in legs.items():
        rest_dir = sub(rest[f"shin.{side}"], rest[f"thigh.{side}"])
        rest_shin = sub(tail[f"shin.{side}"], rest[f"shin.{side}"])
        hinge = cross(sub(knee, start), sub(foot, knee))
        # Bisagra hacia la izquierda de la figura con la rodilla doblada hacia delante.
        hinge = [-1, 0, 0] if length(hinge) < 1e-4 else unit(hinge)
        if hinge[0] > 0:
            hinge = scale(hinge, -1)
        up_q = frame_quat(rest_dir, [-1, 0, 0], sub(knee, start), hinge)
        low_q = frame_quat(rest_shin, [-1, 0, 0], sub(foot, knee), hinge)
        quats[f"thigh.{side}"] = quat_mul(conj(world["pelvis"]), up_q)
        quats[f"shin.{side}"] = quat_mul(conj(up_q), low_q)
    # Hombros con la cinemática directa del tronco, y los brazos hasta las muñecas.
    head = {"pelvis": pelvis}
    for bone in ("spine", "chest", "head", "upperArm.L", "upperArm.R"):
        parent = PARENT[bone]
        head[bone] = add(head[parent], quat_rotate(world[parent], sub(rest[bone], rest[parent])))
    out_, down = spec.get("elbows", [0.6, 1.0])
    for side, s in (("L", -1), ("R", 1)):
        x, y, ahead = spec["hands"][side]
        start = head[f"upperArm.{side}"]
        l1, l2 = length(sub(rest[f"foreArm.{side}"], rest[f"upperArm.{side}"])), length(sub(rest[f"hand.{side}"], rest[f"foreArm.{side}"]))
        elbow, wrist = two_bone(start, [x, y, -ahead], l1, l2, unit([s * out_, -down, 0.35]))
        hinge = cross(sub(elbow, start), sub(wrist, elbow))
        hinge = [1, 0, 0] if length(hinge) < 1e-4 else unit(hinge)
        # En reposo el codo dobla hacia delante: su eje es +X.
        up_q = frame_quat(sub(rest[f"foreArm.{side}"], rest[f"upperArm.{side}"]), [1, 0, 0], sub(elbow, start), hinge)
        low_q = frame_quat(sub(rest[f"hand.{side}"], rest[f"foreArm.{side}"]), [1, 0, 0], sub(wrist, elbow), hinge)
        quats[f"upperArm.{side}"] = quat_mul(conj(world["chest"]), up_q)
        quats[f"foreArm.{side}"] = quat_mul(conj(up_q), low_q)
    return {bone: rounded(quats[bone]) for bone in BONES}, round(pelvis[1] - rest["pelvis"][1], 4) + 0.0


def forward_points(quats, joints):
    """Posiciones (marco glTF) de las cabezas y colas de los huesos con la pose aplicada, raíz en el origen."""
    world_q = {}
    head = {}
    for bone in BONES:
        parent = PARENT[bone]
        rest = joints[bone]["head"]
        if parent is None:
            world_q[bone] = quats[bone]
            head[bone] = list(rest)
            continue
        offset = [rest[i] - joints[parent]["head"][i] for i in range(3)]
        rotated = quat_rotate(world_q[parent], offset)
        head[bone] = [head[parent][i] + rotated[i] for i in range(3)]
        world_q[bone] = quat_mul(world_q[parent], quats[bone])
    tail = {}
    for bone in BONES:
        rest_tail = joints[bone].get("tail")
        if rest_tail is None:
            continue
        offset = [rest_tail[i] - joints[bone]["head"][i] for i in range(3)]
        rotated = quat_rotate(world_q[bone], offset)
        tail[bone] = [head[bone][i] + rotated[i] for i in range(3)]
    return head, tail


def build_pose_table(definitions, joints, contact):
    """{rol: {pose: {"bones": {hueso: q}, "rootY": m}}} desde las definiciones en grados y las articulaciones medidas."""
    table = {}
    for role in sorted(definitions):
        table[role] = {}
        for pose in sorted(definitions[role]):
            quats, root = solve_pose(definitions[role][pose], joints, contact)
            table[role][pose] = {"bones": quats, "rootY": root}
    return table


# Articulaciones nominales (marco glTF, m) de un adulto de 1,78 m de pie con los brazos caídos: solo para las pruebas sin
# Blender y como respaldo documentado; la build usa siempre las medidas de la figura (informe de build_crew_figure.py).
NOMINAL_JOINTS = {
    "root": {"head": [0.0, 0.0, 0.0]},
    "pelvis": {"head": [0.0, 0.98, 0.0]},
    "spine": {"head": [0.0, 1.08, 0.0]},
    "chest": {"head": [0.0, 1.30, 0.0]},
    "head": {"head": [0.0, 1.50, 0.0], "tail": [0.0, 1.78, 0.0]},
    "upperArm.L": {"head": [-0.19, 1.43, 0.0]},
    "upperArm.R": {"head": [0.19, 1.43, 0.0]},
    "foreArm.L": {"head": [-0.22, 1.13, 0.0]},
    "foreArm.R": {"head": [0.22, 1.13, 0.0]},
    "hand.L": {"head": [-0.24, 0.86, 0.0], "tail": [-0.25, 0.68, 0.0]},
    "hand.R": {"head": [0.24, 0.86, 0.0], "tail": [0.25, 0.68, 0.0]},
    "thigh.L": {"head": [-0.10, 0.93, 0.0]},
    "thigh.R": {"head": [0.10, 0.93, 0.0]},
    "shin.L": {"head": [-0.10, 0.50, 0.0], "tail": [-0.10, 0.08, 0.0]},
    "shin.R": {"head": [0.10, 0.50, 0.0], "tail": [0.10, 0.08, 0.0]},
}


def compact_json(data):
    """JSON con sangría 2 y las listas cortas (números, textos) en una línea, como los demás ficheros de balance."""
    import json
    import re
    text = json.dumps(data, ensure_ascii=False, indent=2)
    return re.sub(r"\[\s*([^\[\]{}]*?)\s*\]", lambda m: "[" + ", ".join(x.strip() for x in m.group(1).split(",")) + "]" if m.group(1).strip() else "[]", text) + "\n"


def write_poses(pit_crew_path, definitions, joints, contact, source):
    """Escribe `poses` (y su procedencia `posesSource`) en data/balance/pit-crew.json, sin tocar el resto."""
    import json
    from collections import OrderedDict
    with open(pit_crew_path, encoding="utf-8") as handle:
        data = json.load(handle, object_pairs_hook=OrderedDict)
    data["posesSource"] = source
    data["poses"] = build_pose_table(definitions, joints, contact)
    with open(pit_crew_path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(compact_json(data))
    return data["poses"]


if __name__ == "__main__":
    # Sin Blender: poses con las articulaciones nominales (python tools/assets/pit_crew_poses.py). La build real las
    # rehace con las medidas de la figura (build_assets.py crew).
    import json
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(os.path.dirname(here))
    config = json.load(open(os.path.join(here, "assets.config.json"), encoding="utf-8"))["crew"]
    target = os.path.join(root, "overcut/frontend/src/modules/overcutManager/data/balance/pit-crew.json")
    write_poses(target, config["poses"], NOMINAL_JOINTS, config["figure"]["contact"],
                {"joints": "nominal", "status": "pending", "note": "Articulaciones nominales de pit_crew_poses.py: build_assets.py crew las sustituye por las medidas en la figura."})
    print("poses nominales escritas en", target)
