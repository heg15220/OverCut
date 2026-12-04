"""Piloto genérico humano, sentado con mono, guantes y botas (ADR-001, RF-3D-02, RF-3D-04, RF-3D-05, RNF-02, RNF-03,
RNF-07, SRS §3.3/§6/§7.3).

Uso (lo lanza build_assets.py helmets, con BLENDER_USER_RESOURCES apuntando a la instalación local de MPFB que deja
tools/assets/setup_mpfb.py):
  blender -b --python build_driver_human.py -- <data/helmet-shells.json> <carpeta de salida> <informe.json>
      [--thumbs <carpeta>] [--helmets <mapa época -> GLB de casco>] [--eras 2019,1980] [--lods lod0]

Un cuerpo por época de carcasa (helmet-shells.json `driver`). Pasos:
 1. MPFB crea el humano de MakeHuman con las macros de `driver.macros` y los targets de cuello de la época, y le pone
    el rig `game_engine` con sus pesos. El código de MPFB (GPL) corre solo aquí; al GLB llegan solo la malla base
    hm08, los targets y los pesos, que son CC0 (SRS §3.3/§7.3; registro en manager-helmets.json `driverBase`).
 2. Postura de la época: respaldo inclinado seatBackDeg, cabeza casi horizontal, piernas hacia los pedales y manos en
    el aro medio a las 9:15 (`driver.wheel`), con los dedos cerrados sobre la sección del aro.
 3. La postura se hornea en la malla y pasa a ser la de reposo del esqueleto. Los pesos se reducen a root (todo lo
    estático) y los huesos de los brazos (clavicle, upper_arm, forearm, hand por lado; dedos dentro de hand): el
    runtime mueve las manos con el volante (RF-SIM-01/02: la vista solo lee el ángulo de dirección del motor).
 4. El mono es la piel inflada unos milímetros por material (`driver.suit.offsetM`), con pliegues en codos, rodillas y
    caderas, cuello, cremallera, hombreras, cinturón (por época), puños, guantes con puño largo sobre la manga y botas.
    El cráneo bajo el casco se quita (queda el verdugo con la ranura de los ojos).
 5. GLB por LOD con origen en el punto H, -Z adelante: nodos head_socket, shoulder_l/r, grip_l/r y wheel_ref (extras
    overcutRim con el aro supuesto); HANS desde 2003 como hasta ahora (collarín y correas a los postes del casco).

Determinista (RNF-05): sin aleatoriedad; mismas entradas, mismo GLB.
"""

import json
import math
import os
import sys
import importlib

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import gltf_from_blender, log, script_args  # noqa: E402
from helmet_geometry import Shell, hans_post_tips  # noqa: E402

D2R = math.pi / 180
SIDES = (("l", -1), ("r", 1))   # Blender: el piloto mira a +Y; su izquierda es -X

# Ranuras: blanco para teñir en three.js (driver-figure.json glbFrame); el resto fijo.
MATERIALS = {
    "suit_primary": ("#FFFFFF", 0.8),
    "suit_secondary": ("#FFFFFF", 0.8),
    "suit_accent": ("#FFFFFF", 0.75),
    "gloves": ("#FFFFFF", 0.85),
    "boots": ("#FFFFFF", 0.6),
    "balaclava": ("#D9D9D6", 0.95),
    "skin": ("#C49A7C", 0.6),
    "eyes": ("#2A2522", 0.3),
    "hans": ("#1B1B1D", 0.35),
}

TINT_SLOTS = ["suit_primary", "suit_secondary", "suit_accent", "gloves", "boots"]

# Pesos de MPFB game_engine -> huesos exportados. Lo que no sale aquí va a root.
def bone_map(name):
    for side, _ in SIDES:
        if name == f"clavicle_{side}":
            return f"clavicle_{side}"
        if name == f"upperarm_{side}":
            return f"upper_arm_{side}"
        if name == f"lowerarm_{side}":
            return f"forearm_{side}"
        if name == f"hand_{side}" or (name.endswith(f"_{side}") and name.split("_")[0] in ("thumb", "index", "middle", "ring", "pinky")):
            return f"hand_{side}"
    return "root"


EXPORT_BONES = ["root"] + [f"{b}_{s}" for s, _ in SIDES for b in ("clavicle", "upper_arm", "forearm", "hand")]
EXPORT_PARENT = {"root": None, **{f"clavicle_{s}": "root" for s, _ in SIDES}, **{f"upper_arm_{s}": f"clavicle_{s}" for s, _ in SIDES},
                 **{f"forearm_{s}": f"upper_arm_{s}" for s, _ in SIDES}, **{f"hand_{s}": f"forearm_{s}" for s, _ in SIDES}}
SOURCE_BONE = {"root": "pelvis", **{f"clavicle_{s}": f"clavicle_{s}" for s, _ in SIDES}, **{f"upper_arm_{s}": f"upperarm_{s}" for s, _ in SIDES},
               **{f"forearm_{s}": f"lowerarm_{s}" for s, _ in SIDES}, **{f"hand_{s}": f"hand_{s}" for s, _ in SIDES}}


def mpfb(module):
    try:
        return importlib.import_module(f"bl_ext.user_default.mpfb.{module}")
    except ImportError as error:
        raise SystemExit("MPFB no está instalado en este Blender: ejecutar `python tools/assets/setup_mpfb.py` "
                         f"y lanzar con BLENDER_USER_RESOURCES (lo hace build_assets.py helmets) — {error}")


def material(name):
    colour, rough = MATERIALS[name]
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat["overcutSlot"] = name   # extras distintos: gltf-transform no funde ranuras iguales (suit_primary/secondary)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    c = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    bsdf.inputs["Base Color"].default_value = (*[(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c], 1)
    bsdf.inputs["Roughness"].default_value = rough
    return mat


def update():
    bpy.context.view_layer.update()


# ------------------------------------------------------------------------------------------------ 1. humano

def create_human(driver, era):
    HS = mpfb("services.humanservice").HumanService
    TS = mpfb("services.targetservice").TargetService
    LS = mpfb("services.locationservice").LocationService
    macro = TS.get_default_macro_info_dict()
    macro.update({k: v for k, v in driver["macros"].items() if k != "race"})
    macro["race"] = dict(driver["macros"]["race"])
    body = HS.create_human(macro_detail_dict=macro, feet_on_ground=True, scale=0.1)
    for item in era.get("neckTargets", []):
        path = os.path.join(LS.get_mpfb_data("targets"), *item["target"].split("/")) + ".target.gz"
        TS.load_target(body, path, weight=item["weight"])
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    if body.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    # Punto H = centro de las cabezas de los fémures (cubos de articulación de MakeHuman).
    hip = Vector()
    for group in ("joint-l-upper-leg", "joint-r-upper-leg"):
        gi = body.vertex_groups[group].index
        pts = [v.co for v in body.data.vertices if any(g.group == gi for g in v.groups)]
        hip += sum(pts, Vector()) / len(pts) / 2
    # MakeHuman mira a -Y: media vuelta para mirar a +Y y origen en el punto H.
    rot = Matrix.Rotation(math.pi, 4, "Z")
    body.data.transform(rot @ Matrix.Translation(-hip))
    body.data.update()
    rig = HS.add_builtin_rig(body, driver["rig"])
    update()
    return body, rig


def body_mass(body):
    """Masa estimada (kg) con la densidad media del cuerpo humano: comprobación de las macros."""
    bm = bmesh.new()
    keep = body.vertex_groups["body"].index
    bm.from_mesh(body.data)
    drop = [v for v in bm.verts if not any(g.group == keep for g in body.data.vertices[v.index].groups)]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    vol = abs(bm.calc_volume())
    lo = min(v.co.z for v in bm.verts)
    hi = max(v.co.z for v in bm.verts)
    bm.free()
    return vol * 1010.0, hi - lo


# ------------------------------------------------------------------------------------------------ 2. postura

def pb_head(pb):
    return pb.matrix.translation.copy()


def pb_axis(pb, i):
    return pb.matrix.to_3x3().col[i].normalized()


def rotate_about(pb, rot3, pivot):
    pb.matrix = Matrix.Translation(pivot) @ rot3.to_4x4() @ Matrix.Translation(-pivot) @ pb.matrix
    update()


def aim(pb, direction):
    rotate_about(pb, pb_axis(pb, 1).rotation_difference(direction.normalized()).to_matrix(), pb_head(pb))


def two_bone(a, target, l1, l2, pole):
    d = target - a
    dist = min(d.length, (l1 + l2) * 0.999)
    dn = d.normalized()
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    ang = math.acos(max(-1, min(1, cos_a)))
    side = (pole - dn * pole.dot(dn)).normalized()
    elbow = a + dn * (l1 * math.cos(ang)) + side * (l1 * math.sin(ang))
    return elbow, d.length


def wheel_frame(driver, era):
    w = driver["wheel"]
    t = w["faceTiltDeg"] * D2R
    centre = Vector(era["wheelCentre"])
    normal = Vector((0, -math.cos(t), math.sin(t)))     # hacia el piloto
    up = Vector((0, math.sin(t), math.cos(t)))           # arriba en el plano del aro
    grips = {}
    for side, s in SIDES:
        grips[side] = centre + Vector((s * (w["rimHalfWidthM"] - w["gripInsetM"]), 0, 0)) - up * w["gripDropM"]
    return centre, normal, up, grips


def hand_frame(pose, normal, up, s):
    """Ejes deseados de la mano en el agarre: A muñeca -> nudillos, P normal de la palma (hacia el aro)."""
    h = pose["hand"]
    inward = Vector((-s, 0, 0))
    a = (-normal) * math.cos(h["pitchDeg"] * D2R) + up * math.sin(h["pitchDeg"] * D2R)
    a = (a * math.cos(h["yawDeg"] * D2R) + inward * math.sin(h["yawDeg"] * D2R)).normalized()
    p = (inward - a * inward.dot(a)).normalized()
    p = (Quaternion(a, -s * h["rollDeg"] * D2R) @ p).normalized()
    return a, p


HAND_LOCAL = {}


def hand_axes(pbs, side):
    """Ejes actuales de la mano: A hacia el nudillo del medio, P normal de la palma, fijos en el hueso hand.

    La palma es el lado hacia el que se cierran los dedos: en el rig game_engine una rotación positiva de una falange
    sobre su X local la flexiona, así que la punta va hacia su +Z local (comprobado con una vista de la mano). Se
    miden una vez en reposo, en el marco del hueso hand, para que cerrar los dedos no los cambie.
    """
    hand = pbs[f"hand_{side}"]
    rot = hand.matrix.to_3x3()
    if side not in HAND_LOCAL:
        w = pb_head(hand)
        a = (pb_head(pbs[f"middle_01_{side}"]) - w).normalized()
        z = pb_axis(pbs[f"middle_01_{side}"], 2)
        p = (z - a * z.dot(a)).normalized()
        inv = rot.inverted()
        HAND_LOCAL[side] = (inv @ a, inv @ p, (pb_head(pbs[f"middle_01_{side}"]) - w).length)
    a_l, p_l, _ = HAND_LOCAL[side]
    return (rot @ a_l).normalized(), (rot @ p_l).normalized()


def wrap_finger(pbs, chain, line_point, line_dir, radius, max_deg):
    """Cierra cada falange sobre el aro: gira sobre su X (flexión) hasta que su punta toca el cilindro de la sección."""
    def dist(pt):
        d = pt - line_point
        return (d - line_dir * d.dot(line_dir)).length

    for pb in chain:
        x = pb_axis(pb, 0)
        head = pb_head(pb)
        tip = pb.tail.copy()
        best, best_err = 0.0, abs(dist(tip) - radius)
        for step in range(1, int(max_deg) + 1):
            moved = head + Quaternion(x, step * D2R) @ (tip - head)
            err = abs(dist(moved) - radius)
            if err < best_err:
                best, best_err = step, err
            if dist(moved) < radius:
                break
        if best:
            rotate_about(pb, Quaternion(x, best * D2R).to_matrix(), head)


def pose_driver(rig, driver, era):
    pose = driver["pose"]
    pbs = rig.pose.bones
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"
    update()
    HAND_LOCAL.clear()
    for side, _ in SIDES:
        hand_axes(pbs, side)
    sb = era["seatBackDeg"] * D2R
    # Tronco: la pelvis se inclina hacia atrás alrededor del punto H; luego la curva de la espalda.
    rotate_about(pbs["pelvis"], Matrix.Rotation(sb, 3, "X"), Vector())
    for name, deg in pose["spineBendDeg"].items():
        if deg:
            rotate_about(pbs[name], Matrix.Rotation(-deg * D2R, 3, "X"), pb_head(pbs[name]))
    # Hombros adelantados (escápulas en protracción, como al agarrar el volante).
    torso_up0 = pb_axis(pbs["spine_03"], 1)
    for side, s in SIDES:
        clav = pbs[f"clavicle_{side}"]
        rotate_about(clav, Quaternion(torso_up0, s * pose["clavicleForwardDeg"] * D2R).to_matrix(), pb_head(clav))
    # Cabeza casi vertical (mirando al frente), cuello a medio camino.
    head_axis = max(sb - era["headPitchDeg"] * D2R, 4 * D2R)
    head_up = Vector((0, -math.sin(head_axis), math.cos(head_axis)))
    torso_up = pb_axis(pbs["spine_03"], 1)
    aim(pbs["neck_01"], torso_up.lerp(head_up, pose["neckShare"]))
    aim(pbs["head"], head_up)

    # Piernas hacia los pedales: rodilla levantada kneeLiftM, tobillo bajando hasta el suelo del morro.
    for side, s in SIDES:
        thigh, calf, foot = pbs[f"thigh_{side}"], pbs[f"calf_{side}"], pbs[f"foot_{side}"]
        hip = pb_head(thigh)
        l1, l2 = thigh.bone.length, calf.bone.length
        lift = era["kneeLiftM"]
        knee = Vector((s * pose["kneeHalfM"], hip.y + math.sqrt(max(l1 ** 2 - lift ** 2 - (s * pose["kneeHalfM"] - hip.x) ** 2, 0.01)), hip.z + lift))
        drop = lift - 0.02
        dx = s * pose["ankleHalfM"] - knee.x
        ankle = knee + Vector((dx, math.sqrt(max(l2 ** 2 - drop ** 2 - dx ** 2, 0.01)), -drop))
        aim(thigh, knee - hip)
        aim(calf, ankle - pb_head(calf))
        fp = pose["footPitchDeg"] * D2R
        aim(foot, Vector((0, math.cos(fp), math.sin(fp))))
        aim(pbs[f"ball_{side}"], Vector((0, math.cos(fp), math.sin(fp))))

    # Brazos: muñeca donde la palma abraza el agarre del aro, codo hacia fuera y abajo (IK de dos huesos).
    centre, normal, up, grips = wheel_frame(driver, era)
    h = pose["hand"]
    result = {}
    for side, s in SIDES:
        upper, lower, hand = pbs[f"upperarm_{side}"], pbs[f"lowerarm_{side}"], pbs[f"hand_{side}"]
        a_cur, _ = hand_axes(pbs, side)
        knuckle = HAND_LOCAL[side][2]
        a_t, p_t = hand_frame(pose, normal, up, s)
        grip = grips[side]
        wrist = grip - a_t * (knuckle * h["gripAlongShare"]) - p_t * h["gripPalmM"]
        shoulder = pb_head(upper)
        pole = Vector((s * pose["elbowPole"][0], pose["elbowPole"][1], pose["elbowPole"][2]))
        elbow, reach = two_bone(shoulder, wrist, upper.bone.length, lower.bone.length, pole)
        aim(upper, elbow - shoulder)
        aim(lower, wrist - pb_head(lower))
        # Mano: primero el eje A, luego girar alrededor de A hasta la palma deseada; parte del giro lo toma el
        # antebrazo (pronación) para que la muñeca no se retuerza.
        a_cur, p_cur = hand_axes(pbs, side)
        rotate_about(hand, a_cur.rotation_difference(a_t).to_matrix(), pb_head(hand))
        a_cur, p_cur = hand_axes(pbs, side)
        twist = math.atan2(a_t.dot(p_cur.cross(p_t)), p_cur.dot(p_t))
        fa = pb_axis(lower, 1)
        rotate_about(lower, Quaternion(fa, twist * h["forearmTwistShare"]).to_matrix(), pb_head(lower))
        a_cur, p_cur = hand_axes(pbs, side)
        rotate_about(hand, a_cur.rotation_difference(a_t).to_matrix(), pb_head(hand))
        a_cur, p_cur = hand_axes(pbs, side)
        twist = math.atan2(a_t.dot(p_cur.cross(p_t)), p_cur.dot(p_t))
        rotate_about(hand, Quaternion(a_t, twist).to_matrix(), pb_head(hand))
        # Dedos cerrados sobre la sección del aro (cilindro de radio rimSectionRadiusM + grosor del dedo con guante,
        # eje = tangente del aro en el agarre, que a las 9:15 es el "arriba" del plano del volante).
        w = driver["wheel"]
        for finger in ("index", "middle", "ring", "pinky"):
            chain = [pbs[f"{finger}_{j}_{side}"] for j in ("01", "02", "03")]
            wrap_finger(pbs, chain, grip, up, w["rimSectionRadiusM"] + pose["fingerRadiusM"], pose["fingerMaxCurlDeg"])
        # Pulgar apoyado en la cara del volante que mira al piloto, apuntando hacia dentro (como en las cámaras de a
        # bordo): cada falange apunta a ese punto.
        th = pose["thumb"]
        thumb_tip = grip + normal * (w["rimSectionRadiusM"] + pose["fingerRadiusM"]) * th["faceShare"] + Vector((-s, 0, 0)) * th["inwardM"] + up * th["upM"]
        for j in ("01", "02", "03"):
            pb = pbs[f"thumb_{j}_{side}"]
            aim(pb, thumb_tip - pb_head(pb))
        a_now, p_now = hand_axes(pbs, side)
        log("mano", side, "error muñeca", round((pb_head(hand) - wrist).length, 4), "ángulo A", round(math.degrees(a_now.angle(a_t)), 1),
            "ángulo P", round(math.degrees(p_now.angle(p_t)), 1), "alcance", round(reach, 3))
        result[side] = {"grip": grip, "wrist": wrist, "reach": reach, "armLength": upper.bone.length + lower.bone.length}
    return {"centre": centre, "normal": normal, "up": up, "grips": grips, "arms": result, "headUp": head_up}


# ------------------------------------------------------------------------------------------------ 3. horneado

def bake(body, rig):
    """Postura -> malla; la postura pasa a ser la de reposo. Quita la geometría auxiliar de MakeHuman salvo los ojos."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    for mod in list(body.modifiers):
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    keep = {body.vertex_groups[g].index for g in ("body", "helper-l-eye", "helper-r-eye")}
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    groups = [set(g.group for g in v.groups) for v in body.data.vertices]
    eyes = {body.vertex_groups[g].index for g in ("helper-l-eye", "helper-r-eye")}
    drop = [v for v in bm.verts if not (groups[v.index] & keep)]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return eyes


# ------------------------------------------------------------------------------------------------ 4. mono

def dominant_bone(body, rig):
    """Por vértice: hueso de MPFB con más peso (solo grupos que son huesos del rig; MPFB añade otros grupos como
    toenails o fingernails que no cuentan)."""
    bones = {b.name for b in rig.data.bones}
    names = {g.index: g.name for g in body.vertex_groups}
    out = []
    for v in body.data.vertices:
        best, bw = None, 0
        for g in v.groups:
            n = names[g.group]
            if n not in bones:
                continue
            if g.weight > bw:
                best, bw = n, g.weight
        out.append(best)
    return out


def torso_frame(bones):
    """Eje del tronco (pelvis -> cuello), su frente y la cintura, en reposo ya horneado."""
    pelvis_h = bones["pelvis"].head_local.copy()
    neck = bones["neck_01"]
    up = (neck.head_local - pelvis_h).normalized()
    front = up.cross(Vector((1, 0, 0))).normalized()     # arriba x X (derecha) = adelante (+Y)
    waist = bones["spine_01"].head_local.lerp(bones["spine_02"].head_local, 0.5)
    return pelvis_h, up, front, waist


def torso_angle(c, origin, up, front):
    """Ángulo (grados) de un punto alrededor del eje del tronco: 0 delante, ±180 detrás, + a la derecha del piloto."""
    d = c - origin
    d = d - up * d.dot(up)
    return math.degrees(math.atan2(d.dot(Vector((1, 0, 0))), d.dot(front)))


def cut_bands(body, rig, driver, era, eye_info=None):
    """Corta la malla por los bordes de los paneles y bandas del mono (planos), para que cada borde sea una línea
    limpia y no un diente de sierra de las caras de la malla base: paneles laterales, cinturón, cremallera, cuello,
    puño del guante y de la manga, caña de la bota y hombreras."""
    suit = driver["suit"]
    flags = era["suit"]
    bones = rig.data.bones
    dom = dominant_bone(body, rig)
    origin, up, front, waist = torso_frame(bones)
    torso = {"pelvis", "spine_01", "spine_02", "spine_03"}
    bm = bmesh.new()
    bm.from_mesh(body.data)

    def face_dom(f):
        ds = [dom[v.index] for v in f.verts if v.index < len(dom) and dom[v.index]]
        return max(sorted(set(ds)), key=ds.count) if ds else None

    def cut(co, no, keep):
        faces = [f for f in bm.faces if keep(f)]
        if not faces:
            return
        geom = list({e for f in faces for e in f.edges}) + faces + list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=co, plane_no=no)

    # Etiquetas por cara antes de cortar (los índices de vértice cambian al cortar; los vértices nuevos no tienen
    # dominante propio y se toma el de la cara).
    tag = bm.faces.layers.int.new("dom")
    names = sorted({d for d in dom if d})
    index = {n: i + 1 for i, n in enumerate(names)}
    for f in bm.faces:
        d = face_dom(f)
        f[tag] = index.get(d, 0)
    rev = {i: n for n, i in index.items()}

    def dom_of(f):
        return rev.get(f[tag])

    is_torso = lambda f: dom_of(f) in torso   # noqa: E731
    for deg in (suit["sideFrontDeg"], 180 - suit["sideBackDeg"]):
        for sgn in (-1, 1):
            a = math.radians(sgn * deg)
            direction = front * math.cos(a) + Vector((1, 0, 0)) * math.sin(a)
            cut(origin, up.cross(direction), is_torso)
    cut(waist - up * suit["sideBottomM"], up, is_torso)
    if flags["belt"]:
        for h in (-suit["beltHalfM"], suit["beltHalfM"]):
            cut(waist + up * h, up, is_torso)
    for x in (-suit["zipHalfM"], suit["zipHalfM"]):
        cut(Vector((x, 0, 0)), Vector((1, 0, 0)), lambda f: is_torso(f) and (f.calc_center_median() - origin).dot(front) > 0)
    neck = bones["neck_01"]
    neck_axis = (neck.tail_local - neck.head_local).normalized()
    near_neck = lambda f: dom_of(f) in ("neck_01", "spine_03", "head", "clavicle_l", "clavicle_r")   # noqa: E731
    for d in (-suit["collarBelowM"], suit["collarM"]):
        cut(neck.head_local + neck_axis * d, neck_axis, near_neck)
    for side, _ in SIDES:
        fa = bones[f"lowerarm_{side}"]
        axis = (fa.tail_local - fa.head_local).normalized()
        wrist = bones[f"hand_{side}"].head_local
        for d in (suit["gauntlet"]["lengthM"], suit["gauntlet"]["lengthM"] + suit["cuffM"]):
            cut(wrist - axis * d, axis, lambda f, s=side: dom_of(f) in (f"lowerarm_{s}", f"hand_{s}"))
        calf = bones[f"calf_{side}"]
        axis = (calf.tail_local - calf.head_local).normalized()
        ankle = bones[f"foot_{side}"].head_local
        for d in (suit["bootM"], suit["bootM"] + suit["cuffM"]):
            cut(ankle - axis * d, axis, lambda f, s=side: dom_of(f) in (f"calf_{s}", f"foot_{s}"))
    # Ranura de los ojos del verdugo: rectángulo limpio delante de la cara.
    if eye_info:
        socket, head_up, eye_height = eye_info
        eye = driver["head"]["eyeSlot"]
        fwd = Vector((0, 1, 0))
        fwd = (fwd - head_up * fwd.dot(head_up)).normalized()
        face = lambda f: dom_of(f) in ("head", "neck_01") and (f.calc_center_median() - socket).dot(fwd) > 0.03   # noqa: E731
        for x in (-eye["halfWidthM"], eye["halfWidthM"]):
            cut(socket + Vector((x, 0, 0)), Vector((1, 0, 0)), face)
        for h in (eye_height - eye["halfHeightM"], eye_height + eye["halfHeightM"]):
            cut(socket + head_up * h, head_up, face)
    bm.faces.layers.int.remove(tag)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()


def classify(body, rig, driver, era, eye_groups, socket, head_up):
    """Material por cara según el hueso dominante y la geometría (bandas de acento, paneles, guantes, botas)."""
    suit = driver["suit"]
    flags = era["suit"]
    dom = dominant_bone(body, rig)
    bones = rig.data.bones
    mesh = body.data
    groups = [set(g.group for g in v.groups) for v in mesh.vertices]
    head_up_v = head_up
    # Referencias del tronco en reposo (ya horneado).
    pelvis_h = bones["pelvis"].head_local
    spine3 = bones["spine_03"]
    neck = bones["neck_01"]
    pelvis_h, torso_up, front_v, waist = torso_frame(bones)
    eye_pts = [v.co for v in mesh.vertices if any(g.group in eye_groups for g in v.groups)]
    eye_height = ((sum(eye_pts, Vector()) / len(eye_pts)) - socket).dot(head_up) if eye_pts else 0.0
    slot, extra = {}, {}
    for poly in mesh.polygons:
        c = poly.center
        vids = list(poly.vertices)
        doms = [dom[i] for i in vids]
        if any(groups[i] & eye_groups for i in vids):
            slot[poly.index] = "eyes"
            continue
        known = [x for x in doms if x]
        if not known:
            slot[poly.index] = None   # sin pesos de hueso (uñas): se rellena con las vecinas
            continue
        d = max(sorted(set(known)), key=known.count)
        name = "suit_primary"
        side = "l" if c.x < 0 else "r"
        if d.split("_")[0] in ("thumb", "index", "middle", "ring", "pinky") or d.startswith("hand_"):
            name = "gloves"
        elif d.startswith("lowerarm_"):
            # Puño largo del guante sobre la manga (gauntlet) y puño de la manga justo detrás.
            wrist = bones[f"hand_{side}"].head_local
            fa = bones[f"lowerarm_{side}"]
            along = (wrist - c).dot((fa.tail_local - fa.head_local).normalized())
            if along < suit["gauntlet"]["lengthM"]:
                name = "gloves"
                # Puño del guante ensanchado hacia el codo, por encima de la manga.
                extra[poly.index] = suit["gauntlet"]["flareM"] * max(along, 0) / suit["gauntlet"]["lengthM"]
            elif along < suit["gauntlet"]["lengthM"] + suit["cuffM"]:
                name = "suit_accent"
            elif flags["armStripe"] and _outer_share(c, fa, side) > 1 - suit["armStripeShare"]:
                name = "suit_secondary"
        elif d.startswith(("foot_", "ball_")):
            name = "boots"
        elif d.startswith("calf_"):
            ankle = bones[f"foot_{side}"].head_local
            calf = bones[f"calf_{side}"]
            along = (ankle - c).dot((calf.tail_local - calf.head_local).normalized())
            if along < suit["bootM"]:
                name = "boots"
            elif along < suit["bootM"] + suit["cuffM"]:
                name = "suit_accent"
            elif _outer_share(c, calf, side) > 1 - suit["legStripeShare"]:
                name = "suit_secondary"
        elif d.startswith("thigh_"):
            if _outer_share(c, bones[f"thigh_{side}"], side) > 1 - suit["legStripeShare"]:
                name = "suit_secondary"
        elif d in ("head", "neck_01", "spine_03") or d.startswith("clavicle_"):
            # Bajo el borde superior del cuello del mono (pieza propia, build_collar_and_epaulettes), tela del mono;
            # por encima, el verdugo con la ranura de los ojos en color piel.
            axis = (neck.tail_local - neck.head_local).normalized()
            along = (c - neck.head_local).dot(axis)
            if along >= suit["collarM"] and d in ("head", "neck_01"):
                name = "skin" if _eye_slot(c, socket, head_up, driver["head"], eye_height) else "balaclava"
            elif d == "spine_03":
                name = _torso_slot(c, pelvis_h, torso_up, front_v, waist, suit, flags)
            else:
                name = "suit_primary"
        elif d.startswith("upperarm_"):
            ua = bones[f"upperarm_{side}"]
            if flags["armStripe"] and _outer_share(c, ua, side) > 1 - suit["armStripeShare"]:
                name = "suit_secondary"
        else:
            name = _torso_slot(c, pelvis_h, torso_up, front_v, waist, suit, flags)
        slot[poly.index] = name
    clean_labels(mesh, slot)
    return slot, dom, extra


def clean_labels(mesh, slot, passes=3):
    """Caras sueltas (uñas, pezones, ombligo, dientes de sierra de un panel): toman la etiqueta de sus vecinas."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    neighbours = [[g.index for e in f.edges for g in e.link_faces if g.index != f.index] for f in bm.faces]
    bm.free()
    while any(v is None for v in slot.values()):
        filled = 0
        for i, ns in enumerate(neighbours):
            if slot[i] is None:
                labels = [slot[n] for n in ns if slot[n]]
                if labels:
                    slot[i] = max(sorted(set(labels)), key=labels.count)
                    filled += 1
        if not filled:
            for i in slot:
                slot[i] = slot[i] or "suit_primary"
    for _ in range(passes):
        changed = 0
        for i, ns in enumerate(neighbours):
            if slot[i] == "eyes" or not ns:
                continue
            labels = [slot[n] for n in ns]
            same = labels.count(slot[i])
            if same <= 1:
                best = max(sorted(set(labels)), key=labels.count)
                if labels.count(best) > same:
                    slot[i] = best
                    changed += 1
        if not changed:
            break


def smooth_regions(body, slot, driver, dom):
    """Tela sobre el cuerpo: alisa la anatomía (pecho, ombligo, abdominales) bajo el mono y los dedos de los pies
    dentro de las botas. No toca guantes, verdugo ni ojos."""
    sm = driver["suit"]["smooth"]
    mesh = body.data
    by_vert = [set() for _ in mesh.vertices]
    for poly in mesh.polygons:
        for i in poly.vertices:
            by_vert[i].add(slot[poly.index])
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    cloth = {"suit_primary", "suit_secondary", "suit_accent"}
    suit_verts = [bm.verts[i] for i, ls in enumerate(by_vert) if ls and ls <= cloth]
    boot_verts = [bm.verts[i] for i, ls in enumerate(by_vert) if "boots" in ls and ls <= cloth | {"boots"}]
    # Dedos de los pies (hueso ball_*): se llevan a la envolvente convexa de cada puntera (rellena los huecos entre los
    # dedos: una bota no los marca) y luego se alisan.
    from mathutils.bvhtree import BVHTree
    toe_verts = []
    for side, _ in SIDES:
        toes = [bm.verts[i] for i in range(len(by_vert)) if i < len(dom) and dom[i] == f"ball_{side}"]
        if len(toes) < 8:
            continue
        hull = bmesh.new()
        for v in toes:
            hull.verts.new(v.co)
        bmesh.ops.convex_hull(hull, input=list(hull.verts))
        inner = [v for v in hull.verts if not v.link_faces]
        bmesh.ops.delete(hull, geom=inner, context="VERTS")
        tree = BVHTree.FromBMesh(hull)
        for v in toes:
            hit, _, _, _ = tree.find_nearest(v.co)
            if hit is not None:
                v.co = hit
        hull.free()
        toe_verts += toes
    toe_set = set(toe_verts)
    boot_verts = [v for v in boot_verts if v not in toe_set]
    for verts, repeat in ((suit_verts, sm["suitIterations"]), (boot_verts, sm["bootsIterations"]), (toe_verts, sm["toeIterations"])):
        for _ in range(repeat):
            bmesh.ops.smooth_vert(bm, verts=verts, factor=sm["factor"], use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def _torso_slot(c, origin, up, front, waist, suit, flags):
    """Tronco: cinturón (por época), cremallera en el centro del pecho y paneles laterales (por ángulo)."""
    h = (c - waist).dot(up)
    ang = abs(torso_angle(c, origin, up, front))
    if flags["belt"] and abs(h) < suit["beltHalfM"]:
        return "suit_accent"
    if abs(c.x) < suit["zipHalfM"] and ang < 90 and h > 0:
        return "suit_accent"
    if suit["sideFrontDeg"] < ang < 180 - suit["sideBackDeg"] and h > -suit["sideBottomM"]:
        return "suit_secondary"
    return "suit_primary"


def _eye_slot(c, socket, head_up, head, eye_height):
    """Ranura de los ojos del verdugo (se ve la piel alrededor de los ojos por la visera)."""
    fwd = Vector((0, 1, 0))
    fwd = (fwd - head_up * fwd.dot(head_up)).normalized()
    rel = c - socket
    eye = head["eyeSlot"]
    return rel.dot(fwd) > 0.04 and abs(rel.x) < eye["halfWidthM"] and abs(rel.dot(head_up) - eye_height) < eye["halfHeightM"]


def _outer_share(c, bone, side):
    """0 en la cara interior de la extremidad, 1 en la exterior (hacia el costado del piloto)."""
    axis = (bone.tail_local - bone.head_local).normalized()
    centre = bone.head_local + axis * (c - bone.head_local).dot(axis)
    radial = c - centre
    if radial.length < 1e-6:
        return 0.5
    outward = Vector((1 if side == "r" else -1, 0, 0))
    outward = (outward - axis * outward.dot(axis)).normalized()
    return 0.5 + 0.5 * radial.normalized().dot(outward)


def inflate(body, slot, dom, driver, rig, extra):
    """Mono suelto unos mm sobre la piel (por material) y pliegues en codos, rodillas y caderas."""
    suit = driver["suit"]
    mesh = body.data
    offsets = suit["offsetM"]
    per_vert = [0.0] * len(mesh.vertices)
    count = [0] * len(mesh.vertices)
    for poly in mesh.polygons:
        o = offsets[slot[poly.index]] + extra.get(poly.index, 0.0)
        for i in poly.vertices:
            per_vert[i] = max(per_vert[i], o) if count[i] else o
            count[i] += 1
    folds = suit["folds"]
    joints = []
    for side, _ in SIDES:
        for j in folds["joints"]:
            b = rig.data.bones[f"{j}_{side}"]
            joints.append((b.head_local.copy(), (b.tail_local - b.head_local).normalized()))
    normals = [v.normal.copy() for v in mesh.vertices]
    for i, v in enumerate(mesh.vertices):
        off = per_vert[i]
        if off >= 0.004:   # solo la tela del mono, no guantes ni verdugo
            for head, axis in joints:
                d = (v.co - head)
                along = d.dot(axis)
                radial = (d - axis * along).length
                if abs(along) < folds["reachM"] and radial < 0.09:
                    w = 1 - abs(along) / folds["reachM"]
                    off += folds["amplitudeM"] * w * w * math.sin(2 * math.pi * along / folds["wavelengthM"])
        v.co += normals[i] * off
    mesh.update()


def cull_head(body, slot, socket, head_up, driver):
    """Quita la parte del cráneo que tapa el casco (detrás de las orejas y por encima de la frente)."""
    h = driver["head"]
    mesh = body.data
    fwd = Vector((0, 1, 0))
    fwd = (fwd - head_up * fwd.dot(head_up)).normalized()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    drop = []
    for f in bm.faces:
        if slot.get(f.index) != "balaclava":
            continue
        c = f.calc_center_median()
        rel = c - socket
        if rel.dot(fwd) < h["cullBehindM"] or rel.dot(head_up) > h["cullAboveM"]:
            drop.append(f)
    dropped = set(drop)
    keep_slots = [slot[f.index] for f in bm.faces if f not in dropped]
    bmesh.ops.delete(bm, geom=drop, context="FACES_ONLY")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return {i: s for i, s in enumerate(keep_slots)}


def assign_materials(body, slot):
    names = list(MATERIALS)
    body.data.materials.clear()
    for n in names:
        body.data.materials.append(material(n))
    for poly in body.data.polygons:
        poly.material_index = names.index(slot[poly.index])


# ------------------------------------------------------------------------------------------------ piezas del mono

def _strip_object(name, rows, closed, slot_name, coll, thickness):
    """Malla de banda: rows = [[Vector]] (filas de puntos con el mismo número), cerrada en anillo si closed."""
    verts, faces = [], []
    n = len(rows[0])
    for row in rows:
        verts += [tuple(p) for p in row]
    for r in range(len(rows) - 1):
        for k in range(n if closed else n - 1):
            a, b = r * n + k, r * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, mesh)
    coll.objects.link(ob)
    for m in MATERIALS:
        mesh.materials.append(material(m))
    for poly in mesh.polygons:
        poly.material_index = list(MATERIALS).index(slot_name)
    sol = ob.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1.0
    sol.use_even_offset = True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="sol")
    return ob


def build_collar_and_epaulettes(body, bones, driver, era, coll):
    """Cuello del mono (anillo alrededor del arranque del cuello) y hombreras de rescate (tiras sobre los hombros), como
    piezas propias pegadas a la superficie del mono: bordes limpios que la malla base no da."""
    from mathutils.bvhtree import BVHTree
    suit = driver["suit"]
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    neck = bones["neck_01"]
    axis = (neck.tail_local - neck.head_local).normalized()
    side_v = Vector((1, 0, 0))
    side_v = (side_v - axis * side_v.dot(axis)).normalized()
    fwd = axis.cross(side_v).normalized()
    rows = []
    for along in (-suit["collarBelowM"], suit["collarM"]):
        row = []
        for k in range(suit["collarSegments"]):
            t = 2 * math.pi * k / suit["collarSegments"]
            r = side_v * math.cos(t) + fwd * math.sin(t)
            probe = neck.head_local + axis * along + r * suit["collarProbeM"]
            hit, normal, _, _ = tree.find_nearest(probe)
            row.append(hit + normal * suit["pieceLiftM"])
        rows.append(row)
    parts = [_strip_object("collar", rows, True, "suit_accent", coll, suit["pieceThicknessM"])]
    if era["suit"]["epaulettes"]:
        _, up, _, _ = torso_frame(bones)
        for side, _s in SIDES:
            clav = bones[f"clavicle_{side}"]
            ax = (clav.tail_local - clav.head_local).normalized()
            across = ax.cross(up).normalized()
            rows = []
            steps = 6
            for i in range(steps + 1):
                t = suit["epauletteStart"] + (1.0 - suit["epauletteStart"]) * i / steps
                row = []
                for w in (-suit["epauletteHalfM"], suit["epauletteHalfM"]):
                    start = clav.head_local + ax * clav.length * t + across * w + up * 0.25
                    hit, normal, _, _ = tree.ray_cast(start, -up, 0.5)
                    if hit is None:
                        hit, normal, _, _ = tree.find_nearest(start - up * 0.25)
                    row.append(hit + normal * suit["pieceLiftM"])
                rows.append(row)
            parts.append(_strip_object(f"epaulette_{side}", rows, False, "suit_accent", coll, suit["pieceThicknessM"]))
    return parts


def copy_weights(piece, body):
    """Pesos de cada vértice de la pieza = los del vértice del mono más cercano (para que siga al brazo si hace falta)."""
    from mathutils.kdtree import KDTree
    tree = KDTree(len(body.data.vertices))
    for v in body.data.vertices:
        tree.insert(v.co, v.index)
    tree.balance()
    names = {g.index: g.name for g in body.vertex_groups}
    groups = {}
    for v in piece.data.vertices:
        _, idx, _ = tree.find(v.co)
        for g in body.data.vertices[idx].groups:
            n = names[g.group]
            if n not in groups:
                groups[n] = piece.vertex_groups.new(name=n)
            groups[n].add([v.index], g.weight, "REPLACE")


def join_into(body, pieces):
    if not pieces:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for p in pieces:
        p.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()


# ------------------------------------------------------------------------------------------------ esqueleto exportado

def reskin(body, rig, driver):
    """Pesos reducidos a los huesos exportados (EXPORT_BONES) y esqueleto nuevo solo con esos huesos."""
    names = {g.index: g.name for g in body.vertex_groups}
    rig_bones = {b.name for b in rig.data.bones}
    max_inf = driver["skin"]["maxInfluences"]
    min_w = driver["skin"]["minWeight"]
    new_weights = []
    for v in body.data.vertices:
        acc = {}
        for g in v.groups:
            n = names[g.group]
            if n not in rig_bones or g.weight <= 0:
                continue
            target = bone_map(n)
            acc[target] = acc.get(target, 0) + g.weight
        if not acc:
            acc = {"root": 1.0}
        items = sorted(acc.items(), key=lambda kv: (-kv[1], kv[0]))[:max_inf]
        items = [(k, w) for k, w in items if w >= min_w] or [("root", 1.0)]
        total = sum(w for _, w in items)
        new_weights.append([(k, w / total) for k, w in items])
    heads = {n: (rig.data.bones[SOURCE_BONE[n]].head_local.copy(), rig.data.bones[SOURCE_BONE[n]].tail_local.copy(),
                 rig.data.bones[SOURCE_BONE[n]].matrix_local.copy()) for n in EXPORT_BONES}
    # root en el punto H, apuntando arriba.
    heads["root"] = (Vector((0, 0, 0)), Vector((0, 0, 0.1)), None)
    for g in list(body.vertex_groups):
        body.vertex_groups.remove(g)
    groups = {n: body.vertex_groups.new(name=n) for n in EXPORT_BONES}
    for i, ws in enumerate(new_weights):
        for k, w in ws:
            groups[k].add([i], w, "REPLACE")
    # Esqueleto nuevo.
    old = rig
    arm_data = bpy.data.armatures.new("driver_rig")
    arm = bpy.data.objects.new("driver_rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for n in EXPORT_BONES:
        eb = arm_data.edit_bones.new(n)
        head, tail, mat = heads[n]
        eb.head, eb.tail = head, tail
        if mat is not None:
            eb.align_roll(mat.to_3x3().col[2])
    for n in EXPORT_BONES:
        if EXPORT_PARENT[n]:
            arm_data.edit_bones[n].parent = arm_data.edit_bones[EXPORT_PARENT[n]]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = arm
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    bpy.data.objects.remove(old, do_unlink=True)
    return arm


# ------------------------------------------------------------------------------------------------ HANS

def skin_tube(name, points, edges, radius, coll):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in points], edges, [])
    ob = bpy.data.objects.new(name, mesh)
    coll.objects.link(ob)
    skin = ob.modifiers.new("skin", "SKIN")
    skin.use_smooth_shade = True
    for i in range(len(points)):
        mesh.skin_vertices[0].data[i].radius = radius
    mesh.skin_vertices[0].data[0].use_root = True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="skin")
    return ob


def build_hans(driver, rig_bones, socket, shell, coll, body):
    """Collarín HANS (desde 2003): yugo detrás del cuello, brazos sobre los trapecios que bajan por el pecho y placa
    trasera con las correas a los postes del casco. Los puntos de control se pegan a la superficie del mono (BVH)."""
    from mathutils.bvhtree import BVHTree
    hc = driver["hansCollar"]
    neck = rig_bones["neck_01"]
    base = neck.head_local.copy()
    _, up, fwd, _ = torso_frame(rig_bones)     # el collarín apoya en el tronco, no sigue al cuello
    right = Vector((1, 0, 0))
    back = -fwd
    yoke = hc["yokeHalfM"]
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    lift = hc["thicknessM"] * 0.6

    def snap(pt):
        hit, normal, _, _ = tree.find_nearest(pt)
        return hit + normal * lift if hit is not None else pt

    def path(points, steps=3):
        out = []
        for i in range(len(points) - 1):
            for k in range(steps):
                out.append(snap(points[i].lerp(points[i + 1], k / steps)))
        out.append(snap(points[-1]))
        return out

    arm = lambda sx: [base + back * 0.07, base + right * sx * yoke * 0.75 + back * 0.03 - up * 0.02, base + right * sx * yoke + fwd * 0.04 - up * 0.07,   # noqa: E731
                      base + right * sx * yoke * 0.75 + fwd * 0.09 - up * hc["chestDropM"]]
    left, right_arm = path(list(reversed(arm(-1)))), path(arm(1))
    pts = left + right_arm[1:]
    edges = [(i, i + 1) for i in range(len(pts) - 1)]
    mid = len(left) - 1
    pts.append(snap(base + back * 0.07) + back * 0.01 + up * hc["backHeightM"])
    edges.append((mid, len(pts) - 1))
    r = (hc["thicknessM"], hc["thicknessM"])
    parts = [skin_tube("hans", pts, edges, r, coll)]
    anchor = pts[-1] - up * hc["backHeightM"] * 0.15
    for tip in [socket + Vector(p) for p in hans_post_tips(shell)]:
        start = anchor + right * (0.03 if tip.x > 0 else -0.03)
        parts.append(skin_tube("tether", [start, start.lerp(tip, 0.5), tip], [(0, 1), (1, 2)], (0.006, 0.003), coll))
    for p in parts:
        p.data.materials.clear()
        for n in MATERIALS:
            p.data.materials.append(material(n))
        for poly in p.data.polygons:
            poly.material_index = list(MATERIALS).index("hans")
    return parts


# ------------------------------------------------------------------------------------------------ main

def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def build_era(driver, era, shell, lod):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coll = bpy.context.scene.collection
    body, rig = create_human(driver, era)
    mass, height = body_mass(body)
    posed = pose_driver(rig, driver, era)
    bones = rig.data.bones
    eye_groups = bake(body, rig)
    # Centro de la cabeza (head_socket): a lo largo del hueso head y algo adelante.
    hb = bones["head"]
    head_up = (hb.tail_local - hb.head_local).normalized()
    fwd = Vector((0, 1, 0))
    fwd = (fwd - head_up * fwd.dot(head_up)).normalized()
    socket = hb.head_local + (hb.tail_local - hb.head_local) * driver["head"]["socketAlong"] + fwd * driver["head"]["socketForwardM"]
    eye_pts = [v.co for v in body.data.vertices if any(g.group in eye_groups for g in v.groups)]
    eye_height = ((sum(eye_pts, Vector()) / len(eye_pts)) - socket).dot(head_up)
    cut_bands(body, rig, driver, era, (socket, head_up, eye_height))
    slot, dom, extra = classify(body, rig, driver, era, eye_groups, socket, head_up)
    smooth_regions(body, slot, driver, dom)
    inflate(body, slot, dom, driver, rig, extra)
    slot = cull_head(body, slot, socket, head_up, driver)
    assign_materials(body, slot)
    pieces = build_collar_and_epaulettes(body, bones, driver, era, coll)
    for piece in pieces:
        copy_weights(piece, body)
    join_into(body, pieces)
    shoulders = {side: bones[f"upperarm_{side}"].head_local.copy() for side, _ in SIDES}
    hands = {side: (bones[f"hand_{side}"].head_local.copy(), bones[f"hand_{side}"].matrix_local.copy()) for side, _ in SIDES}
    hans = build_hans(driver, bones, socket, shell, coll, body) if era["hans"] else []
    arm = reskin(body, rig, driver)
    for p in hans:
        # El HANS va con el tronco: pegado a root.
        bpy.ops.object.select_all(action="DESELECT")
        p.select_set(True)
        body.select_set(True)
        bpy.context.view_layer.objects.active = body
        g = p.vertex_groups.new(name="root")
        g.add(list(range(len(p.data.vertices))), 1.0, "REPLACE")
        bpy.ops.object.join()
    if lod.get("decimate", 1.0) < 1.0:
        dec = body.modifiers.new("dec", "DECIMATE")
        dec.ratio = lod["decimate"]
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_move_to_index(modifier="dec", index=0)
        bpy.ops.object.modifier_apply(modifier="dec")
    body.name = body.data.name = "driver_body"
    for key in list(body.keys()):   # propiedades de MPFB (macros): no van al GLB
        del body[key]
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.shade_smooth()
    root = bpy.data.objects.new("driver", None)
    coll.objects.link(root)
    arm.parent = root
    empties = []

    def empty(name, at, rot=None):
        node = bpy.data.objects.new(name, None)
        coll.objects.link(node)
        node.parent = root
        node.location = at
        if rot is not None:
            node.rotation_mode = "QUATERNION"
            node.rotation_quaternion = rot
        empties.append(node)
        return node

    empty("head_socket", socket)
    for side, _ in SIDES:
        empty(f"shoulder_{side}", shoulders[side])
    # Agarres: centro de la sección del aro que abraza cada mano, con el marco del aro. Ejes locales en Blender X =
    # derecha, Y = -normal, Z = arriba del aro, para que en el GLB (export_yup: Y_gltf = Z_blender, Z_gltf = -Y_blender)
    # queden X = derecha del piloto, Y = arriba en el plano del aro y Z = normal del aro hacia el piloto.
    wheel = driver["wheel"]
    frame = Matrix((Vector((1, 0, 0)), -posed["normal"], posed["up"])).transposed().to_quaternion()
    for side, _ in SIDES:
        g = empty(f"grip_{side}", posed["grips"][side], frame)
        g["overcutHandBone"] = f"hand_{side}"
    ref = empty("wheel_ref", posed["centre"], frame)
    rim = {"halfWidthM": wheel["rimHalfWidthM"], "halfHeightM": wheel["rimHalfHeightM"], "sectionRadiusM": wheel["rimSectionRadiusM"],
           "gripInsetM": wheel["gripInsetM"], "gripDropM": wheel["gripDropM"], "faceTiltDeg": wheel["faceTiltDeg"]}
    ref["overcutRim"] = json.dumps(rim)
    root["overcutShell"] = era["shell"]
    root["overcutRig"] = json.dumps({"bones": EXPORT_BONES, "parents": EXPORT_PARENT})
    return {"body": body, "arm": arm, "root": root, "empties": empties, "socket": socket, "posed": posed, "mass": mass,
            "height": height, "shoulders": shoulders}


def export(built, path):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in (built["root"], built["arm"], built["body"], *built["empties"]):
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                              export_materials="EXPORT", export_extras=True, export_skins=True, export_animations=False,
                              export_def_bones=False, export_rest_position_armature=True)


def main():
    args = script_args()
    shells_path, out_dir, report_path = args[0], args[1], args[2]
    thumbs = args[args.index("--thumbs") + 1] if "--thumbs" in args else None
    helmets = json.loads(open(args[args.index("--helmets") + 1], encoding="utf-8").read()) if "--helmets" in args else {}
    only_eras = set(args[args.index("--eras") + 1].split(",")) if "--eras" in args else None
    only_lods = set(args[args.index("--lods") + 1].split(",")) if "--lods" in args else None
    data = json.loads(open(shells_path, encoding="utf-8").read())
    driver = data["driver"]
    specs = {s["id"]: s for s in data["shells"]}
    report = []
    for era in driver["eras"]:
        if only_eras and era["shell"] not in only_eras:
            continue
        shell = Shell(specs[era["shell"]], data["geometry"])
        entry = {"shell": era["shell"], "lods": {}}
        for lod in driver["lods"]:
            if only_lods and lod["name"] not in only_lods:
                continue
            built = build_era(driver, era, shell, lod)
            tris = triangles(built["body"])
            limit = driver["maxTriangles"][lod["name"]]
            if tris > limit:
                raise SystemExit(f"cuerpo {era['shell']} {lod['name']}: {tris} triángulos > {limit}")
            os.makedirs(out_dir, exist_ok=True)
            path = os.path.join(out_dir, f"driver-{era['shell']}.{lod['name']}.glb")
            export(built, path)
            posed = built["posed"]
            g = lambda v: [round(c, 4) for c in gltf_from_blender(*v)]   # noqa: E731
            entry["lods"][lod["name"]] = {"file": os.path.basename(path), "triangles": tris}
            entry["headSocket"] = g(built["socket"])
            entry["wheelCentre"] = g(posed["centre"])
            entry["wheelNormal"] = g(posed["normal"])
            entry["wheelUp"] = g(posed["up"])
            entry["grips"] = {side: g(posed["grips"][side]) for side, _ in SIDES}
            entry["shoulders"] = {side: g(built["shoulders"][side]) for side, _ in SIDES}
            entry["reach"] = {side: {"wristToShoulderM": round(posed["arms"][side]["reach"], 4), "armM": round(posed["arms"][side]["armLength"], 4)} for side, _ in SIDES}
            w = driver["wheel"]
            entry["rim"] = {"halfWidthM": w["rimHalfWidthM"], "halfHeightM": w["rimHalfHeightM"], "sectionRadiusM": w["rimSectionRadiusM"],
                            "gripInsetM": w["gripInsetM"], "gripDropM": w["gripDropM"], "faceTiltDeg": w["faceTiltDeg"]}
            entry["skeleton"] = {"root": "root", "bones": EXPORT_BONES, "parents": EXPORT_PARENT,
                                 "arms": {side: {"clavicle": f"clavicle_{side}", "upperArm": f"upper_arm_{side}", "forearm": f"forearm_{side}",
                                                 "hand": f"hand_{side}"} for side, _ in SIDES}}
            entry["materials"] = {"tint": TINT_SLOTS, "fixed": [m for m in MATERIALS if m not in TINT_SLOTS]}
            entry["massKg"] = round(built["mass"], 1)
            entry["heightM"] = round(built["height"], 3)
            log("piloto", era["shell"], lod["name"], tris, "triángulos", f"{built['mass']:.1f} kg", f"{built['height']:.3f} m")
            if thumbs and lod["name"] == "lod0":
                review(os.path.join(thumbs, f"driver-{era['shell']}"), built, helmets.get(era["shell"]), driver)
        report.append(entry)
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=1)


# ------------------------------------------------------------------------------------------------ revisión

def review(prefix, built, helmet, driver):
    """Vistas de revisión: frente, lado, tres cuartos y cenital, con casco en head_socket y el aro supuesto."""
    scene = bpy.context.scene
    socket = built["socket"]
    if helmet and os.path.exists(helmet):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=helmet)
        for ob in set(bpy.data.objects) - before:
            if ob.parent is None:
                ob.location = socket
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.14, location=socket)
    posed = built["posed"]
    w = driver["wheel"]
    # Aro: elipse con la sección del agarre, en el plano del volante.
    bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=w["rimSectionRadiusM"] / w["rimHalfWidthM"], major_segments=48, minor_segments=10)
    ring = bpy.context.active_object
    ring.scale = (w["rimHalfWidthM"], w["rimHalfHeightM"] / w["rimHalfWidthM"] * w["rimHalfWidthM"], w["rimHalfWidthM"])
    ring.scale = (w["rimHalfWidthM"], w["rimHalfHeightM"], w["rimHalfWidthM"])
    ring.rotation_mode = "QUATERNION"
    frame = Matrix((Vector((1, 0, 0)), posed["normal"], posed["up"])).transposed()
    ring.rotation_quaternion = frame.to_quaternion() @ Quaternion((1, 0, 0), 0)
    # El toro de Blender está en el plano XY; su normal Z debe ir a la normal del volante.
    ring.rotation_quaternion = Matrix((Vector((1, 0, 0)), posed["up"], posed["normal"])).transposed().to_quaternion()
    ring.location = posed["centre"]
    rim_mat = bpy.data.materials.new("rim")
    rim_mat.use_nodes = True
    rim_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
    ring.data.materials.append(rim_mat)
    for name, colour in (("suit_primary", (0.55, 0.02, 0.02, 1)), ("suit_secondary", (0.85, 0.85, 0.85, 1)), ("suit_accent", (0.02, 0.02, 0.02, 1)),
                         ("gloves", (0.04, 0.04, 0.05, 1)), ("boots", (0.05, 0.05, 0.05, 1))):
        bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = colour
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.57, 0.6, 1)
    scene.world = world
    light = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    light.data.energy = 3.5
    light.rotation_euler = (0.7, 0.2, -0.8)
    scene.collection.objects.link(light)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = 640
    os.makedirs(os.path.dirname(prefix), exist_ok=True)
    target = Vector((0, 0.15, 0.3))
    views = {"front": (Vector((0, 1, 0.25)), 2.4, 50), "side": (Vector((-1, 0, 0.05)), 2.6, 50), "34": (Vector((-1.0, 0.55, 0.35)), 2.6, 50),
             "top": (Vector((0.001, 0.0, 1)), 2.6, 50), "hands": (Vector((-0.35, -0.55, 0.75)), 1.0, 50),
             "grip-out": (Vector((-1, 0.2, 0.25)), 0.45, 50), "grip-top": (Vector((0.15, -0.35, 1)), 0.45, 50), "grip-front": (Vector((-0.2, 1, 0.3)), 0.45, 50),
             "grip-driver": (Vector((0.3, -1, 0.35)), 0.45, 50), "head-side": (Vector((-1, 0.1, 0.1)), 0.7, 50),
             "head-front": (Vector((0.15, 1, 0.1)), 0.7, 50), "tcam": (Vector((0, -0.6, 1)), 1.1, 40)}
    for name, (direction, dist, lens) in views.items():
        t = posed["centre"] if name == "hands" else posed["grips"]["l"] if name.startswith("grip") else socket if name.startswith("head") else posed["centre"].lerp(socket, 0.5) if name == "tcam" else target
        cam.location = t + direction.normalized() * dist
        cam.data.lens = lens
        cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{prefix}.{name}.png"
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
