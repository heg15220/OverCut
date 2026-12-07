"""Poses del mecánico como cuaterniones locales por hueso (HUD-PIT §6.2, HP-5; RF-SIM-12, RF-3D-04, RNF-05, RNF-07).

Python puro (sin bpy): lo usa tools/assets/blender/build_pit_crew.py con las articulaciones medidas en la figura y
build_assets.py crew para escribir `poses` en data/balance/pit-crew.json. Así la tabla de poses es reproducible y se
puede comprobar sin Blender (tools/assets/test_pit_crew_poses.py).

Marco: el del GLB en three.js (glTF): X a la derecha de la figura, Y arriba, Z hacia atrás (la figura mira a -Z).
build_pit_crew.py deja cada hueso con la rotación de reposo identidad (solo traslación), así que el cuaternión local
de un hueso es su giro respecto al padre en ese mismo marco, y el runtime lo copia tal cual (`bone.quaternion`).

Definición de una pose (assets.config.json `crew.poses.<rol>.<pose>`): {hueso: [x, y, z]} en grados, Euler en orden
XYZ de three.js. Convenios con este marco: X positivo levanta brazo o muslo hacia delante y echa atrás el tronco o la
cabeza (X negativo = inclinarse hacia delante, mirar abajo); la rodilla dobla con X negativo en `shin`; Z positivo lleva
el brazo derecho hacia fuera (el izquierdo sale con Z negativo). Huesos sin entrada: identidad.

`rootY`: lo que hay que bajar (negativo) la raíz para que el punto más bajo de la pose (suela o rodilla) toque el
suelo, con la cinemática directa sobre las articulaciones medidas (`joints`, marco glTF, metros).
"""

import math

BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R",
         "thigh.L", "thigh.R", "shin.L", "shin.R"]
PARENT = {"root": None, "pelvis": "root", "spine": "pelvis", "chest": "spine", "head": "chest",
          "upperArm.L": "chest", "upperArm.R": "chest", "foreArm.L": "upperArm.L", "foreArm.R": "upperArm.R",
          "hand.L": "foreArm.L", "hand.R": "foreArm.R", "thigh.L": "pelvis", "thigh.R": "pelvis", "shin.L": "thigh.L", "shin.R": "thigh.R"}


def quat_from_euler_xyz(deg):
    """Cuaternión [x, y, z, w] de un Euler XYZ en grados (la fórmula de three.js Quaternion.setFromEuler, orden XYZ)."""
    x, y, z = (math.radians(a) / 2 for a in deg)
    c1, c2, c3 = math.cos(x), math.cos(y), math.cos(z)
    s1, s2, s3 = math.sin(x), math.sin(y), math.sin(z)
    return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]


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


def local_quats(definition):
    """{hueso: [x, y, z, w]} para los 15 huesos (identidad donde la pose no dice nada)."""
    unknown = sorted(set(definition) - set(BONES))
    if unknown:
        raise ValueError(f"huesos desconocidos en la pose: {unknown}")
    return {bone: rounded(quat_from_euler_xyz(definition[bone])) if bone in definition else [0.0, 0.0, 0.0, 1.0] for bone in BONES}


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


def root_drop(quats, joints, contact):
    """Bajada de la raíz (m, <= 0 salvo que la pose levante los pies) para que el punto más bajo toque el suelo.

    contact = {"soleM": altura del tobillo sobre la suela en reposo, "kneeM": radio de la rodilla}: los candidatos son
    los tobillos (cola de `shin`) menos soleM y las rodillas (cabeza de `shin`) menos kneeM.
    """
    head, tail = forward_points(quats, joints)
    lows = []
    for side in ("L", "R"):
        lows.append(tail[f"shin.{side}"][1] - contact["soleM"])
        lows.append(head[f"shin.{side}"][1] - contact["kneeM"])
    rest_low = min(joints[f"shin.{s}"]["tail"][1] for s in ("L", "R")) - contact["soleM"]
    return round(rest_low - min(lows), 4) + 0.0   # + 0.0: nunca -0.0 en el JSON


def build_pose_table(definitions, joints, contact):
    """{rol: {pose: {"bones": {hueso: q}, "rootY": m}}} desde las definiciones en grados y las articulaciones medidas."""
    table = {}
    for role in sorted(definitions):
        table[role] = {}
        for pose in sorted(definitions[role]):
            quats = local_quats(definitions[role][pose])
            table[role][pose] = {"bones": quats, "rootY": root_drop(quats, joints, contact)}
    return table


# Articulaciones nominales (marco glTF, m) de un adulto de 1,78 m de pie con los brazos caídos: solo para las pruebas sin
# Blender y como respaldo documentado; la build usa siempre las medidas de la figura (informe de build_pit_crew.py).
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
