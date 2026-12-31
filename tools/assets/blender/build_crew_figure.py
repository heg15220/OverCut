"""Figura del mecánico de boxes en GLB (HUD-PIT §6.2 y §11; ADR-001, RF-SIM-12, RF-STF-07, RF-3D-02, RF-3D-06, RNF-02,
RNF-03, RNF-05, RNF-07, SRS §3.3/§6/§7.3). Lo lanza build_assets.py crew:

  blender -b --python-exit-code 1 --python build_crew_figure.py -- <trabajo.json>

 1. Humano MakeHuman (malla hm08, CC0) con MPFB, que solo corre aquí (GPL), y las macros del piloto.
 2. Postura A para la ropa: mono con pliegues de tela simulada (crew_garment.py), guantes con dedos, botas y cuello.
 3. Relieve de la malla fina (pliegues, costuras, cinturón, cremallera, rodilleras) horneado en un mapa normal y uno de
    sombra; la malla del juego se reduce por nivel de detalle y comparte esos mapas.
 4. Cabezas por época en nodos aparte: casco (base de Miopass, CC-BY 4.0, modificada), sotocasco, cara, gorra y orejeras.
 5. Esqueleto: los 15 huesos de pit_crew_poses.BONES más pies y dedos. En el GLB cada hueso queda con giro identidad de
    pie y con los brazos caídos (el marco de las poses), aunque la malla se modeló en A: lo resuelven las matrices de enlace.

Determinista (RNF-05). El informe lleva articulaciones, marcos de las manos, triángulos y procedencia.
"""

import json
import math
import os
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
from common import log, script_args  # noqa: E402
import build_driver_human as human  # noqa: E402
import crew_garment as wear  # noqa: E402
import pit_crew_poses  # noqa: E402

SIDES = (("L", "l", -1), ("R", "r", 1))
FINGERS = ("index", "middle", "ring", "pinky")
MATERIALS = {
    "suit_primary": ("#FFFFFF", 0.82, 0.0), "gloves": ("#FFFFFF", 0.78, 0.0), "boots": ("#FFFFFF", 0.62, 0.0),
    "crew_helmet": ("#FFFFFF", 0.22, 0.0), "visor": ("#15181C", 0.08, 0.2), "balaclava": ("#FFFFFF", 0.92, 0.0),
    "skin": ("#FFFFFF", 0.62, 0.0), "eyes": ("#E9E6E0", 0.25, 0.0), "hair": ("#FFFFFF", 0.9, 0.0),
    "cap": ("#FFFFFF", 0.85, 0.0), "ears": ("#FFFFFF", 0.45, 0.0),
}


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    colour, rough, metal = MATERIALS[name]
    mat = bpy.data.materials.new(name)
    mat["overcutSlot"] = name
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    rgb = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    bsdf.inputs["Base Color"].default_value = (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb], 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def bone_of(name):
    """Hueso de MPFB game_engine -> hueso de la figura."""
    for ours, theirs, _ in SIDES:
        if name.endswith(f"_{theirs}"):
            stem = name[:-2]
            if stem.startswith(FINGERS):
                return f"{'fingersA' if stem.endswith('01') else 'fingersB'}.{ours}"
            if stem.startswith("thumb"):
                return f"hand.{ours}" if stem.endswith("01") else f"thumb.{ours}"
            for prefix, bone in (("clavicle", "chest"), ("upperarm", f"upperArm.{ours}"), ("lowerarm", f"foreArm.{ours}"), ("hand", f"hand.{ours}"),
                                 ("thigh", f"thigh.{ours}"), ("calf", f"shin.{ours}"), ("foot", f"foot.{ours}"), ("ball", f"foot.{ours}")):
                if stem.startswith(prefix):
                    return bone
    if name.startswith(("neck", "head", "jaw", "eye")):
        return "head"
    if name.startswith("spine_03"):
        return "chest"
    if name.startswith("spine"):
        return "spine"
    return "pelvis"


# ------------------------------------------------------------------------------------------------ 1. humano en A

def pose_a(rig, spec):
    pbs = rig.pose.bones
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"
    human.update()
    for _ours, theirs, s in SIDES:
        for bone, key in (("upperarm", "upperArm"), ("lowerarm", "foreArm"), ("hand", "hand")):
            d = spec[key]
            human.aim(pbs[f"{bone}_{theirs}"], Vector((s * d[0], d[1], d[2])))


def measure(rig):
    """Articulaciones en la postura A (Blender) y los dedos de cada mano."""
    b = rig.data.bones
    head = lambda n: np.array(b[n].head_local)   # noqa: E731
    tail = lambda n: np.array(b[n].tail_local)   # noqa: E731
    j = {"root": np.zeros(3), "pelvis": head("pelvis"), "spine": head("spine_01"), "chest": head("spine_03"), "head": head("neck_01"), "headTop": tail("head")}
    for ours, theirs, _ in SIDES:
        j[f"upperArm.{ours}"] = head(f"upperarm_{theirs}")
        j[f"foreArm.{ours}"] = head(f"lowerarm_{theirs}")
        j[f"hand.{ours}"] = head(f"hand_{theirs}")
        j[f"fingersA.{ours}"] = np.mean([head(f"{f}_01_{theirs}") for f in FINGERS], 0)
        j[f"fingersB.{ours}"] = np.mean([head(f"{f}_02_{theirs}") for f in FINGERS], 0)
        j[f"fingerTip.{ours}"] = np.mean([tail(f"{f}_03_{theirs}") for f in FINGERS[:3]], 0)
        j[f"index.{ours}"] = head(f"index_01_{theirs}")
        j[f"pinky.{ours}"] = head(f"pinky_01_{theirs}")
        j[f"thumb.{ours}"] = head(f"thumb_02_{theirs}")
        j[f"thigh.{ours}"] = head(f"thigh_{theirs}")
        j[f"shin.{ours}"] = head(f"calf_{theirs}")
        j[f"foot.{ours}"] = head(f"foot_{theirs}")
        j[f"toe.{ours}"] = tail(f"ball_{theirs}")
    return j


def weights_of(body, bones):
    """Pesos de MPFB sumados por hueso de la figura: matriz vértices x huesos."""
    names = {g.index: g.name for g in body.vertex_groups}
    index = {b: k for k, b in enumerate(bones)}
    target = {i: index[bone_of(n)] for i, n in names.items() if n.split("_")[0] in {
        "pelvis", "spine", "neck", "head", "clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball", "thumb", *FINGERS}}
    out = np.zeros((len(body.data.vertices), len(bones)))
    for v in body.data.vertices:
        for g in v.groups:
            if g.group in target:
                out[v.index, target[g.group]] += g.weight
    total = out.sum(1)
    out[total == 0, index["pelvis"]] = 1
    return out / out.sum(1)[:, None]


def human_a(job, config, bones):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    driver = json.load(open(job["shells"], encoding="utf-8"))["driver"]
    body, rig = human.create_human(driver, {})
    pose_a(rig, config["figure"]["garmentPose"])
    eye_groups = human.bake(body, rig)
    floor = Vector((0, 0, -min(v.co.z for v in body.data.vertices)))
    body.data.transform(Matrix.Translation(floor))
    joints = {k: (v + np.array(floor) if k != "root" else v) for k, v in measure(rig).items()}
    weights = weights_of(body, bones)
    eyes = np.array([any(g.group in eye_groups for g in v.groups) for v in body.data.vertices])
    hb = rig.data.bones["head"]
    up = (hb.tail_local - hb.head_local).normalized()
    ahead = Vector((0, 1, 0))
    ahead = (ahead - up * ahead.dot(up)).normalized()
    socket = hb.head_local + floor + (hb.tail_local - hb.head_local) * driver["head"]["socketAlong"] + ahead * driver["head"]["socketForwardM"]
    for g in list(body.vertex_groups):
        body.vertex_groups.remove(g)
    bpy.data.objects.remove(rig, do_unlink=True)
    body.name = body.data.name = "human"
    return body, joints, weights, eyes, socket


def dominant(mesh, weights):
    """Hueso dominante de cada cara (índice en la tabla de huesos)."""
    out = np.empty(len(mesh.polygons), dtype=int)
    for p in mesh.polygons:
        out[p.index] = int(np.argmax(weights[list(p.vertices)].sum(0)))
    return out


# ------------------------------------------------------------------------------------------------ 2. piezas

def set_group(ob, name, values):
    group = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
    for k, v in enumerate(values):
        group.add([k], float(v), "REPLACE")


def group_values(ob, name):
    index = ob.vertex_groups[name].index
    out = np.zeros(len(ob.data.vertices))
    for v in ob.data.vertices:
        for g in v.groups:
            if g.group == index:
                out[v.index] = g.weight
    return out


def skin(ob, places, source, weights, bones, fold=None, rounds=0):
    """Pesos de `ob`: los de la piel más próxima a `places`; `fold` manda un hueso a otro (la manga no sigue a la mano)."""
    tree = source["tree"]
    got = np.zeros((len(places), len(bones)))
    for k, p in enumerate(places):
        near = tree.find_n(Vector(p), 4)
        w = np.array([1 / (d + 1e-4) for _co, _i, d in near])
        got[k] = (weights[[i for _co, i, _d in near]] * (w / w.sum())[:, None]).sum(0)
    for a, b in (fold or {}).items():
        got[:, bones.index(b)] += got[:, bones.index(a)]
        got[:, bones.index(a)] = 0
    if rounds:
        got = wear.smooth(got, wear.edges_of(ob.data), rounds, 0.5)
    for k, bone in enumerate(bones):
        if got[:, k].max() > 1e-3:
            set_group(ob, bone, got[:, k])
    return got


def rigid(ob, bone):
    set_group(ob, bone, np.ones(len(ob.data.vertices)))


def shade(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


NO_HANDS = {f"{b}.{s}": f"foreArm.{s}" for s in ("L", "R") for b in ("hand", "fingersA", "fingersB", "thumb")}
NO_FEET = {f"foot.{s}": f"shin.{s}" for s in ("L", "R")}


def suit_relief(ob, joints, zones, relief):
    """Costuras, cremallera, rodilleras y puños en la malla fina del mono, por su sitio en el patrón."""
    co = wear.coords(ob.data)
    n = wear.normals(ob.data)
    rest = np.column_stack([group_values(ob, f"rest{a}") * 2.4 - 1.2 for a in "XYZ"])
    arm, way = group_values(ob, "zArm"), group_values(ob, "zArmWay")
    leg, leg_way = group_values(ob, "zLeg"), group_values(ob, "zLegWay")
    torso = (arm < 0.5) & (leg < 0.5)
    push = np.zeros(len(co))
    depth, width = relief["seamM"], relief["seamWidthM"]

    def seam(distance, where, twin=0.0):
        d = np.abs(np.abs(distance) - twin) if twin else np.abs(distance)
        push[where] = np.minimum(push[where], -depth * (1 - wear.ease(d[where] / width)))
    front = rest[:, 1] > joints["chest"][1]
    mid = joints["chest"][1] + 0.0
    x, y, z = rest.T
    zip_half = relief["zipM"]
    zone = torso & front & (np.abs(x) < zip_half)
    push[zone] += relief["raiseM"] * wear.ease((zip_half - np.abs(x[zone])) / 0.004)
    seam(np.abs(x) - zip_half, torso & front)
    seam(x, torso & front, 0.0)
    seam(z - relief["yokeM"][0], torso & front, 0.006)
    seam(z - relief["yokeM"][1], torso & ~front, 0.006)
    seam(y - mid, torso & (np.abs(x) > 0.1))
    seam(way - 0.045, arm > 0.5)
    for s, side in (("L", -1), ("R", 1)):
        mine = (arm > 0.5) & (x * side > 0)
        axis = np.asarray(joints[f"foreArm.{s}"]) - np.asarray(joints[f"upperArm.{s}"])
        axis /= np.linalg.norm(axis)
        ahead = np.array([0, 1, 0]) - axis * axis[1]
        ahead /= np.linalg.norm(ahead)
        rel = rest - np.asarray(joints[f"upperArm.{s}"])
        seam(rel @ ahead, mine & ((rel @ np.cross(axis, ahead)) * side < 0))
        # Codera: panel acolchado por detrás del codo.
        pad = mine & (way > 0.4) & (way < 0.62) & ((rel @ ahead) < 0.0)
        push[pad] += relief["raiseM"] * (0.6 + 0.4 * np.cos((way[pad] - 0.4) / 0.22 * 5 * 2 * math.pi))
        leg_side = (leg > 0.5) & (x * side > 0)
        t = np.clip(leg_way, 0, 1)
        hip, knee, ankle = (np.asarray(joints[f"{b}.{s}"]) for b in ("thigh", "shin", "foot"))
        line = np.where(t[:, None] < 0.5, hip + (knee - hip) * t[:, None] * 2, knee + (ankle - knee) * (t[:, None] * 2 - 1))
        off = rest - line
        seam(off[:, 1], leg_side)
        knee_pad = leg_side & (t > 0.4) & (t < 0.64) & (off[:, 1] > 0.012) & (np.abs(off[:, 0]) < 0.052)
        push[knee_pad] += relief["raiseM"] * (0.75 + 0.45 * np.cos((t[knee_pad] - 0.4) / 0.24 * 6 * 2 * math.pi))
        pocket = leg_side & (np.abs(off[:, 1]) < 0.055) & (off[:, 0] * side > 0.02) & (t > 0.16) & (t < 0.36)
        push[pocket] += relief["raiseM"] * 0.8
        seam((t - 0.2) * 0.85, pocket)
    rib = (arm > 0.5) & (way > 0.93)
    push[rib] += relief["raiseM"] * np.cos(way[rib] * 2 * math.pi / 0.014) * 0.6
    wear.set_coords(ob.data, co + n * push[:, None])


def make_suit(body, solid, cloth, joints, weights, bones, spec, cache):
    suit = wear.keep_faces(body, "suit", cloth)
    wear.subdivide(suit, 1)
    if cache and os.path.exists(cache):
        saved = np.load(cache)
        zones = {k: saved[k] for k in ("arm", "armWay", "leg", "legWay", "rest", "waistZ")}
        wear.set_coords(suit.data, saved["co"])
    else:
        zones = wear.drape(suit, solid, joints, spec["suit"])
        if cache:
            np.savez(cache, co=wear.coords(suit.data), **zones)
    for g in list(suit.vertex_groups):
        suit.vertex_groups.remove(g)
    for k, axis in enumerate("XYZ"):
        set_group(suit, f"rest{axis}", (zones["rest"][:, k] + 1.2) / 2.4)
    for name, key in (("zArm", "arm"), ("zArmWay", "armWay"), ("zLeg", "leg"), ("zLegWay", "legWay")):
        set_group(suit, name, zones[key])
    skin(suit, zones["rest"], source_of(body), weights, bones, {**NO_HANDS, **NO_FEET}, rounds=6)
    suit.data.materials.clear()
    suit.data.materials.append(material("suit_primary"))
    return suit, zones


SOURCES = {}


def source_of(body):
    from mathutils.kdtree import KDTree
    if body.name not in SOURCES:
        co = wear.coords(body.data)
        tree = KDTree(len(co))
        for k, p in enumerate(co):
            tree.insert(Vector(p), k)
        tree.balance()
        SOURCES[body.name] = {"tree": tree, "co": co}
    return SOURCES[body.name]


def make_belt(suit, joints, zones, spec):
    """Cinturón cosido con hebilla en la cintura, por fuera de la tela."""
    z = float(zones["waistZ"])
    half = spec["heightM"] / 2
    torso = wear.keep_faces(suit, "waist", np.array([abs(p.center.z - z) < 0.2 and abs(p.center.x) < 0.3 for p in suit.data.polygons]))
    ring = wear.hull_ring(wear.slice_points(torso, z), spec["around"], spec["outM"], start=(0, 1))
    bpy.data.objects.remove(torso, do_unlink=True)
    level = lambda dz, grow: np.column_stack([ring + (ring - ring.mean(0)) / np.linalg.norm(ring - ring.mean(0), axis=1)[:, None] * grow, np.full(len(ring), z + dz)])   # noqa: E731
    verts, faces = wear.loft([level(-half, -0.012), level(-half, 0), level(-half * 0.5, 0.0015), level(half * 0.5, 0.0015), level(half, 0), level(half, -0.012)])
    belt = wear.new_object("belt", verts, faces, [material("suit_primary")])
    bk, d = spec["buckleM"], ring[:, 1].max() + 0.004
    bm = bmesh.new()
    bm.from_mesh(belt.data)
    cube = bmesh.ops.create_cube(bm, size=1)["verts"]
    bmesh.ops.transform(bm, matrix=Matrix.Translation((0, d, z)) @ Matrix.Diagonal((bk[0], 0.012, bk[1], 1)), verts=cube)
    bm.to_mesh(belt.data)
    bm.free()
    return belt


def make_glove(body, weights, dom, bones, joints, side, spec):
    s = "R" if side > 0 else "L"
    hand = [bones.index(f"{b}.{s}") for b in ("hand", "fingersA", "fingersB", "thumb")]
    fore = bones.index(f"foreArm.{s}")
    centre = np.array([p.center for p in body.data.polygons])
    t, _ = wear.along(centre, joints[f"foreArm.{s}"], joints[f"hand.{s}"])
    want = np.isin(dom, hand) | ((dom == fore) & (t > spec["cuffFrom"]))
    glove = wear.keep_faces(body, f"glove{s}", want)
    co = wear.coords(glove.data)
    skin(glove, co, source_of(body), weights, bones)
    ed = wear.edges_of(glove.data)
    grown = wear.smooth(co, ed, spec["smoothRounds"], 0.35)
    wear.set_coords(glove.data, grown)
    way, _ = wear.along(co, joints[f"foreArm.{s}"], joints[f"hand.{s}"])
    wear.set_coords(glove.data, grown + wear.normals(glove.data) * (spec["thickM"] + spec["cuffM"] * wear.ease((0.99 - way) / 0.06))[:, None])
    glove.data.materials.clear()
    glove.data.materials.append(material("gloves"))
    return glove


def glove_relief(ob, joints, side, spec):
    """Refuerzo del dorso, nudillos y costura de los dedos en la malla fina del guante."""
    s = "R" if side > 0 else "L"
    co, n = wear.coords(ob.data), wear.normals(ob.data)
    wrist, knuckle = np.asarray(joints[f"hand.{s}"]), np.asarray(joints[f"fingersA.{s}"])
    ahead = (knuckle - wrist) / np.linalg.norm(knuckle - wrist)
    across = np.asarray(joints[f"pinky.{s}"]) - np.asarray(joints[f"index.{s}"])
    across -= ahead * (across @ ahead)
    across /= np.linalg.norm(across)
    back = np.cross(ahead, across) * (1 if side > 0 else -1)
    if back[0] * side < 0:
        back = -back
    rel = co - wrist
    way = rel @ ahead / np.linalg.norm(knuckle - wrist)
    facing = n @ back
    push = np.zeros(len(co))
    pad = (facing > 0.45) & (way > 0.25) & (way < 0.86)
    push[pad] = spec["raiseM"]
    knuckles = (facing > 0.35) & (way > 0.92) & (way < 1.16)
    push[knuckles] = spec["raiseM"] * 1.5
    ribs = (facing > 0.4) & (way > 1.3)
    push[ribs] = spec["raiseM"] * 0.7 * (np.cos(way[ribs] * 2 * math.pi / 0.14) > 0)
    strap = (way > -0.32) & (way < -0.06)
    push[strap] += spec["raiseM"]
    push = wear.smooth_scalar(push, wear.edges_of(ob.data), 2)
    wear.set_coords(ob.data, co + n * push[:, None])


def make_heads(body, weights, bones, joints, eyes, socket, job, config, lod):
    """Las cabezas de cada época, en objetos aparte: { nombre: objeto }."""
    H = config["figure"]["heads"]
    out = {}
    centre = np.array([p.center for p in body.data.polygons])
    dom = dominant(body.data, weights)
    is_eye = np.array([all(eyes[v] for v in p.vertices) for p in body.data.polygons])
    neck_z = joints["head"][2]
    above = (centre[:, 2] > neck_z - 0.045) & (np.abs(centre[:, 0]) < 0.11) & np.isin(dom, [bones.index("head"), bones.index("chest")])
    eye = wear.coords(body.data)[eyes]
    eye_z, eye_y = float(eye[:, 2].mean()), float(eye[:, 1].max())

    # Sotocasco: cuello y barbilla bajo el casco.
    hood = wear.keep_faces(body, "hood", above & ~is_eye & (centre[:, 2] < socket.z + 0.03))
    skin(hood, wear.coords(hood.data), source_of(body), weights, bones)
    co = wear.smooth(wear.coords(hood.data), wear.edges_of(hood.data), 6, 0.5)
    wear.set_coords(hood.data, co)
    wear.set_coords(hood.data, co + wear.normals(hood.data) * 0.004)
    hood.data.materials.clear()
    hood.data.materials.append(material("balaclava"))
    helmet = load_helmet(job["helmetBase"], config["helmet"])
    helmet.data.transform(Matrix.Translation(socket))
    rigid(helmet, "head")
    out["head_helmet"] = [hood, helmet]

    # Cara al aire: piel, ojos y pelo corto.
    face = wear.keep_faces(body, "face", above & ~is_eye)
    skin(face, wear.coords(face.data), source_of(body), weights, bones)
    face.data.materials.clear()
    face.data.materials.append(material("skin"))
    balls = wear.keep_faces(body, "balls", is_eye)
    rigid(balls, "head")
    balls.data.materials.clear()
    balls.data.materials.append(material("eyes"))
    balls.data.materials.append(material("hair"))
    for p in balls.data.polygons:
        side = 1 if p.center.x > 0 else -1
        mid = eye[(eye[:, 0] * side) > 0].mean(0)
        if math.hypot(p.center.x - mid[0], p.center.z - mid[2]) < H["irisM"] and p.center.y > mid[1]:
            p.material_index = 1
    fc = wear.coords(face.data)
    ear = np.abs(fc[:, 0]) > np.percentile(np.abs(fc[:, 0]), 99.2) * 0.97
    line = eye_z + H["hairline"]["frontM"] - np.clip((eye_y - H["hairline"]["templeM"] - fc[:, 1]) / 0.03, 0, 1) * H["hairline"]["dropM"] - np.clip((eye_y - 0.13 - fc[:, 1]) / 0.03, 0, 1) * 0.055
    hairy = (fc[:, 2] > line) & ~ear
    hair = wear.keep_faces(face, "hair", np.array([all(hairy[v] for v in p.vertices) for p in face.data.polygons]))
    hair.data.materials.clear()
    hair.data.materials.append(material("hair"))
    hc = wear.coords(hair.data)
    rim = np.ones(len(hc))
    for loop in wear.boundary_loops(hair.data):
        rim[loop] = 0.15
    wear.set_coords(hair.data, hc + wear.normals(hair.data) * (H["hairM"] * wear.smooth_scalar(rim, wear.edges_of(hair.data), 1))[:, None])
    out["head_bare"] = [face, balls, hair]

    # Gorra: la copa sigue el contorno del cráneo; visera curva al frente.
    C = H["cap"]
    base_z = eye_z + C["fromM"]
    top_z = float(fc[:, 2].max())
    rings = []
    for k in range(C["rings"]):
        a = k / C["rings"] * math.pi / 2
        z = base_z + (top_z + C["outM"] - base_z) * math.sin(a)
        ring = wear.hull_ring(wear.slice_points(face, min(z - C["outM"] * math.sin(a), top_z - 0.004)), C["around"], C["outM"], start=(0, 1))
        rings.append(np.column_stack([ring, np.full(len(ring), z)]))
    mid = rings[-1].mean(0)
    rings.append(np.column_stack([mid[:2] + (rings[-1][:, :2] - mid[:2]) * 0.1, np.full(C["around"], top_z + C["outM"] + 0.001)]))
    inner = rings[0].copy()
    inner[:, :2] = mid[:2] + (inner[:, :2] - mid[:2]) * 0.95
    verts, faces = wear.loft([inner, *rings], cap_high=True)
    cap = wear.new_object("cap", verts, faces, [material("cap")])
    brim_v, brim_f = [], []
    front = rings[0][:, 1].max()
    cols, rows = C["brimCols"], 4
    for layer in (0.0, -0.0035):
        for r in range(rows + 1):
            for c in range(cols + 1):
                u = c / cols * 2 - 1
                ang = u * C["brimDeg"] * math.pi / 180
                radius_x = np.abs(rings[0][:, 0]).max()
                edge_y = mid[1] + (front - mid[1]) * math.cos(ang)
                x = radius_x * math.sin(ang) * (1 + 0.04 * r / rows)
                y = edge_y - 0.004 + C["brimM"] * (r / rows) * (1 - 0.35 * u * u)
                brim_v.append((x, y, base_z + 0.004 + layer - C["brimDropM"] * (r / rows) - C["brimCurveM"] * u * u))
    per = (rows + 1) * (cols + 1)
    for layer in (0, 1):
        for r in range(rows):
            for c in range(cols):
                a = layer * per + r * (cols + 1) + c
                quad = (a, a + cols + 1, a + cols + 2, a + 1)
                brim_f.append(quad if layer else quad[::-1])
    border = [r * (cols + 1) for r in range(rows)] + [rows * (cols + 1) + c for c in range(cols)] + [r * (cols + 1) + cols for r in range(rows, 0, -1)]
    for a, b in zip(border, border[1:] + [cols]):
        brim_f.append((a, a + per, b + per, b))
    brim = wear.new_object("brim", brim_v, brim_f, [material("cap")])
    rigid(cap, "head")
    rigid(brim, "head")
    out["cap"] = [cap, brim]

    # Orejeras de protección: dos copas y la diadema por encima de la gorra.
    E = H["ears"]
    half = float(np.abs(fc[(np.abs(fc[:, 2] - (eye_z - 0.02)) < 0.03)][:, 0]).max())
    at_y, at_z = float(mid[1]) - E["backM"], eye_z + E["aboveEyeM"]
    bm = bmesh.new()
    for side in (-1, 1):
        for radius, depth, off in ((E["cupM"], 0.03, 0.022), (E["cupM"] * 0.86, 0.014, 0.043), (E["cupM"] * 0.98, 0.012, 0.004)):
            cup = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=radius, radius2=radius * (0.86 if off > 0.01 else 1), depth=depth)["verts"]
            bmesh.ops.transform(bm, matrix=Matrix.Translation((side * (half + off - 0.012), at_y, at_z)) @ Matrix.Rotation(side * math.pi / 2, 4, "Y") @ Matrix.Diagonal((1.25, 1, 1, 1)), verts=cup)
    steps, w = 22, 0.011
    grid = []
    rise = top_z + E["bandAboveM"] - at_z
    for k in range(steps + 1):
        a = k / steps * math.pi
        for dy, r in ((-w, 1.0), (w, 1.0), (w, 1.03), (-w, 1.03)):
            grid.append(bm.verts.new((-(half + 0.014) * r * math.cos(a), at_y + dy, at_z + rise * r * math.sin(a) ** 0.8)))
    for k in range(steps):
        for c in range(4):
            a, b = k * 4 + c, k * 4 + (c + 1) % 4
            bm.faces.new((grid[a], grid[a + 4], grid[b + 4], grid[b]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("ears")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material("ears"))
    ears = bpy.data.objects.new("ears", mesh)
    bpy.context.scene.collection.objects.link(ears)
    rigid(ears, "head")
    out["ears"] = [ears]
    return out


def load_helmet(path, spec):
    if not os.path.exists(path):
        raise SystemExit(f"falta la base del casco {path}: build_assets.py helmets la prepara (prepare_helmet_base.py)")
    with bpy.data.libraries.load(path, link=False) as (_src, dst):
        dst.collections = ["helmet"]
    coll = dst.collections[0]
    bpy.context.scene.collection.children.link(coll)
    pieces = []
    for ob in list(coll.objects):
        kind = ob.name.split(".")[0]
        if ob.type != "MESH" or kind not in spec["keepParts"]:
            bpy.data.objects.remove(ob, do_unlink=True)
            continue
        mw = ob.matrix_world.copy()
        ob.data = ob.data.copy()
        ob.parent = None
        ob.matrix_world = mw
        ob.data.materials.clear()
        ob.data.materials.append(material("visor" if kind in spec["visorParts"] else "crew_helmet"))
        for p in ob.data.polygons:
            p.material_index = 0
        bpy.context.scene.collection.objects.link(ob)
        coll.objects.unlink(ob)
        pieces.append(ob)
    helmet = join(pieces, "helmet")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.data.collections.remove(coll)
    return helmet


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


def reduce(ob, target, symmetric=False):
    tris = triangles(ob)
    if tris > target:
        dec = ob.modifiers.new("dec", "DECIMATE")
        dec.ratio = target / tris
        dec.use_symmetry = symmetric
        wear.apply(ob, "dec")
    return ob


def copy_of(ob, name):
    out = ob.copy()
    out.data = ob.data.copy()
    out.name = out.data.name = name
    bpy.context.scene.collection.objects.link(out)
    return out


# ------------------------------------------------------------------------------------------------ 3. UV y horneado

def charts(ob, joints, kind):
    """Isla de cada cara: por zona del patrón y cara delantera o trasera."""
    co = wear.coords(ob.data)
    centre = np.array([co[list(p.vertices)].mean(0) for p in ob.data.polygons])
    if kind != "suit":
        return None
    arm, leg = group_values(ob, "zArm"), group_values(ob, "zLeg")
    of = lambda v: np.array([v[list(p.vertices)].mean() for p in ob.data.polygons])   # noqa: E731
    arm, leg = of(arm) > 0.5, of(leg) > 0.5
    side = centre[:, 0] > 0
    front = centre[:, 1] > joints["chest"][1]
    for s, right in (("L", False), ("R", True)):
        a, b = np.asarray(joints[f"upperArm.{s}"]), np.asarray(joints[f"hand.{s}"])
        axis = (b - a) / np.linalg.norm(b - a)
        mine = arm & (side == right)
        rel = centre[mine] - a
        front[mine] = (rel - np.outer(rel @ axis, axis))[:, 1] > 0
        hip, knee, ankle = (np.asarray(joints[f"{k}.{s}"]) for k in ("thigh", "shin", "foot"))
        mine = leg & (side == right)
        z = centre[mine][:, 2]
        line = np.interp(z, [ankle[2], knee[2], hip[2]], [ankle[1], knee[1], hip[1]])
        front[mine] = centre[mine][:, 1] > line
    return front * 1 + arm * 2 + leg * 4 + side * 8 * (arm | leg)


def unwrap(ob, chart, margin=0.006):
    mesh = ob.data
    if chart is not None:
        # Islas limpias: cada cara adopta la carta de la mayoría de sus vecinas.
        by_edge = {}
        for p in mesh.polygons:
            for key in p.edge_keys:
                by_edge.setdefault(key, []).append(p.index)
        for _ in range(6):
            fresh = chart.copy()
            for p in mesh.polygons:
                votes = [chart[q] for key in p.edge_keys for q in by_edge[key] if q != p.index]
                if votes:
                    best = max(sorted(set(votes)), key=votes.count)
                    if votes.count(best) > len(votes) / 2:
                        fresh[p.index] = best
            chart = fresh
        seams = {key for key, faces in by_edge.items() if len(faces) == 2 and chart[faces[0]] != chart[faces[1]]}
        for e in mesh.edges:
            e.use_seam = e.key in seams
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    if chart is None:
        bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=margin)
    else:
        bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def pack(objects, margin):
    """Las islas de todas las piezas en un solo atlas, a la misma escala por metro."""
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake_maps(pairs, size, spec, folder):
    """Normal y sombra de cada pareja (malla del juego, malla fina) en un atlas común. Devuelve las dos imágenes."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.seed = 0
    if not scene.world:
        scene.world = bpy.data.worlds.new("bake")
    scene.world.light_settings.distance = spec["aoDistanceM"]
    images = {}
    for kind in ("normal", "shade"):
        image = bpy.data.images.new(f"crew_{kind}", size, size, alpha=False, float_buffer=False, is_data=kind == "normal")
        image.generated_color = (0.5, 0.5, 1, 1) if kind == "normal" else (1, 1, 1, 1)
        images[kind] = image
    mats = {m for low, _high in pairs for m in low.data.materials}
    for mat in mats:
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.name = "bake"
        mat.node_tree.nodes.active = node
    for kind, image in images.items():
        for mat in mats:
            mat.node_tree.nodes["bake"].image = image
        scene.cycles.samples = 1 if kind == "normal" else spec["aoSamples"]
        for low, high in pairs:
            bpy.ops.object.select_all(action="DESELECT")
            high.hide_render = False
            high.select_set(True)
            low.select_set(True)
            bpy.context.view_layer.objects.active = low
            hidden = [ob for ob in scene.objects if ob.type == "MESH" and ob not in (low, high) and not ob.hide_render]
            for ob in hidden:
                ob.hide_render = True
            bpy.ops.object.bake(type="NORMAL" if kind == "normal" else "AO", use_selected_to_active=True, cage_extrusion=spec["cageM"], max_ray_distance=spec["cageM"] * 2.5,
                                margin=spec["marginPx"], use_clear=False)
            for ob in hidden:
                ob.hide_render = False
    for mat in mats:
        mat.node_tree.nodes.remove(mat.node_tree.nodes["bake"])
    # La sombra sale como color base: el tinte del equipo la multiplica. Se abre para que la luz del juego mande.
    px = np.empty(size * size * 4, dtype=np.float32)
    images["shade"].pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, :3] = np.clip(spec["shadeFloor"] + (1 - spec["shadeFloor"]) * np.power(np.clip(px[:, :3], 0, 1), spec["shadeGamma"]), 0, 1)
    images["shade"].pixels.foreach_set(px.ravel())
    for kind, image in images.items():
        image.filepath_raw = os.path.join(folder, f"crew_{kind}.png")
        image.file_format = "PNG"
        image.save()
        image.pack()
    return images


def wear_maps(images, names):
    for name in names:
        mat = material(name)
        tree = mat.node_tree
        bsdf = tree.nodes["Principled BSDF"]
        colour = tree.nodes.new("ShaderNodeTexImage")
        colour.image = images["shade"]
        tree.links.new(colour.outputs[0], bsdf.inputs["Base Color"])
        relief = tree.nodes.new("ShaderNodeTexImage")
        relief.image = images["normal"]
        bump = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(relief.outputs[0], bump.inputs["Color"])
        tree.links.new(bump.outputs[0], bsdf.inputs["Normal"])


# ------------------------------------------------------------------------------------------------ 4. esqueleto y GLB

PARENT = {**pit_crew_poses.PARENT, **pit_crew_poses.EXTRA_PARENT}
g3 = lambda v: [float(v[0]), float(v[2]), -float(v[1])]   # noqa: E731  (Blender -> glTF)


def hang(joints, spec):
    """De la postura A a los brazos caídos: giro de cada hueso del brazo y sitio de cada articulación (Blender)."""
    turn = {}
    at = {k: np.array(v, dtype=float) for k, v in joints.items()}
    d = spec["restArmDir"]
    for ours, _theirs, s in SIDES:
        down = Vector((s * d[0], d[1], d[2])).normalized()
        chain = [("upperArm", "foreArm"), ("foreArm", "hand"), ("hand", "fingersA")]
        for bone, tip in chain:
            a, b = joints[f"{bone}.{ours}"], joints[f"{tip}.{ours}"]
            turn[f"{bone}.{ours}"] = np.array(Vector(b - a).normalized().rotation_difference(down).to_matrix())
        for bone in ("fingersA", "fingersB", "thumb"):
            turn[f"{bone}.{ours}"] = turn[f"hand.{ours}"]
        for tip, bone in (("foreArm", "upperArm"), ("hand", "foreArm"), ("fingersA", "hand"), ("thumb", "hand"), ("index", "hand"), ("pinky", "hand"), ("fingersB", "fingersA"), ("fingerTip", "fingersB")):
            at[f"{tip}.{ours}"] = at[f"{bone}.{ours}"] + turn[f"{bone}.{ours}"] @ (joints[f"{tip}.{ours}"] - joints[f"{bone}.{ours}"])
    return turn, at


def hand_frame(at, s, side):
    """Marco de la mano de pie (glTF): hacia los nudillos, hacia el meñique, la palma y el centro del agarre."""
    ahead = at[f"fingersA.{s}"] - at[f"hand.{s}"]
    length = float(np.linalg.norm(ahead))
    ahead = ahead / length
    across = at[f"pinky.{s}"] - at[f"index.{s}"]
    across -= ahead * (across @ ahead)
    across /= np.linalg.norm(across)
    palm = np.cross(ahead, across)
    if palm[0] * side > 0:
        palm = -palm
    grip = ahead * length * 0.86 + palm * 0.034
    return {k: [round(c, 4) for c in g3(v)] for k, v in (("along", ahead), ("across", across), ("palm", palm), ("grip", grip))}


def armature(joints, bones):
    data = bpy.data.armatures.new("crew_rig")
    arm = bpy.data.objects.new("crew_rig", data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for n in bones:
        eb = data.edit_bones.new(n)
        eb.head = joints[n]
        eb.tail = Vector(joints[n]) + Vector((0, 0, 0.08))
    for n in bones:
        if PARENT[n]:
            data.edit_bones[n].parent = data.edit_bones[PARENT[n]]
    bpy.ops.object.mode_set(mode="OBJECT")
    root = bpy.data.objects.new("crew", None)
    bpy.context.scene.collection.objects.link(root)
    arm.parent = root
    return root, arm


def bind(ob, arm, bones):
    for g in list(ob.vertex_groups):
        if g.name not in bones:
            ob.vertex_groups.remove(g)
    for n in bones:
        if n not in ob.vertex_groups:
            ob.vertex_groups.new(name=n)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    for key in list(ob.keys()):
        del ob[key]
    ob.parent = arm
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    shade(ob)


def standing_rest(path, turn, joints, at, extras):
    """Reescribe el esqueleto del GLB: cada articulación queda de pie con los brazos caídos y giro identidad, y sus matrices
    de enlace llevan la malla de la postura A hasta ahí. Un cuaternión de pit-crew.json gira así el hueso en el marco de la figura."""
    raw = open(path, "rb").read()
    jlen = struct.unpack_from("<I", raw, 12)[0]
    gltf = json.loads(raw[20:20 + jlen])
    blob = bytearray(raw[20 + jlen + 8:])
    nodes = gltf["nodes"]
    name_of = {i: n.get("name", "") for i, n in enumerate(nodes)}
    for j in {j for s in gltf["skins"] for j in s["joints"]}:
        name = name_of[j]
        for key in ("matrix", "rotation", "scale"):
            nodes[j].pop(key, None)
        parent = PARENT[name]
        nodes[j]["translation"] = [round(c, 6) for c in (np.array(g3(at[name])) - (np.array(g3(at[parent])) if parent else 0))]
    swap = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)
    done = set()
    for s in gltf["skins"]:
        acc = gltf["accessors"][s["inverseBindMatrices"]]
        view = gltf["bufferViews"][acc["bufferView"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        if start in done:
            continue
        done.add(start)
        for k, j in enumerate(s["joints"]):
            name = name_of[j]
            r = swap @ turn.get(name, np.eye(3)) @ swap.T
            m = np.eye(4)
            m[:3, :3] = r
            m[:3, 3] = -r @ np.array(g3(joints[name]))
            struct.pack_into("<16f", blob, start + 64 * k, *m.T.ravel())
    for n in nodes:
        if n.get("name") == "crew":
            n["extras"] = {"overcutRig": extras}
    text = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    text += b" " * (-len(text) % 4)
    out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(blob)) + struct.pack("<II", len(text), 0x4E4F534A) + text
    open(path, "wb").write(out + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


# ------------------------------------------------------------------------------------------------ vistas de trabajo

def look(path, at=(0, 0, 0.95), eye=(1.6, 3.4, 1.5), lens=70, size=(900, 1200)):
    """Vista EEVEE de la escena, para revisar la ropa durante la build (--review)."""
    scene = bpy.context.scene
    if not bpy.data.objects.get("review_cam"):
        cam = bpy.data.objects.new("review_cam", bpy.data.cameras.new("review_cam"))
        scene.collection.objects.link(cam)
        scene.camera = cam
        for name, energy, rot in (("key", 3.2, (0.9, 0.2, 2.6)), ("fill", 0.8, (1.1, 0, 4.4)), ("back", 1.5, (1.0, 0, 0.6))):
            light = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
            light.data.energy = energy
            light.rotation_euler = rot
            scene.collection.objects.link(light)
        world = bpy.data.worlds.new("review")
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.38, 0.42, 1)
        world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
        scene.world = world
    cam = scene.camera
    cam.location = eye
    cam.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    job = json.load(open(script_args()[0], encoding="utf-8"))
    config = json.load(open(job["config"], encoding="utf-8"))["crew"]
    spec = config["figure"]
    review = job.get("review")
    if review:
        os.makedirs(review, exist_ok=True)
    bones = pit_crew_poses.BONES + pit_crew_poses.EXTRA_BONES
    body, joints, weights, eyes, socket = human_a(job, config, bones)
    dom = dominant(body.data, weights)
    centre = np.array([p.center for p in body.data.polygons])
    neck = joints["head"]
    ends = [bones.index(f"{b}.{s}") for b in ("hand", "fingersA", "fingersB", "thumb", "foot") for s in ("L", "R")]
    cloth = ~np.isin(dom, ends) & (centre[:, 2] < neck[2] + 0.02 + (centre[:, 1] < neck[1]) * 0.02) & (centre[:, 2] > spec["suit"]["hemZ"])
    solid = wear.keep_faces(body, "solid", np.ones(len(cloth), bool))
    suit, zones = make_suit(body, solid, cloth, joints, weights, bones, spec, job.get("drapeCache"))
    pieces = {"suit": suit, "belt": make_belt(suit, joints, zones, spec["belt"]), "collar": wear.collar(suit, joints, spec["collar"], "collar", material("suit_primary"))}
    rigid(pieces["belt"], "pelvis")
    set_group(pieces["belt"], "spine", np.full(len(pieces["belt"].data.vertices), 0.5))
    set_group(pieces["belt"], "pelvis", np.full(len(pieces["belt"].data.vertices), 0.5))
    skin(pieces["collar"], wear.coords(pieces["collar"].data), source_of(body), weights, bones, rounds=2)
    for side in (-1, 1):
        s = "R" if side > 0 else "L"
        pieces[f"glove{s}"] = make_glove(body, weights, dom, bones, joints, side, spec["glove"])
        shoe = wear.boot(body, side, joints, spec["boot"], spec["boot"]["around"], f"boot{s}", material("boots"))
        z = wear.coords(shoe.data)[:, 2]
        up = wear.ease((z - joints[f"foot.{s}"][2] - 0.01) / 0.08)
        set_group(shoe, f"shin.{s}", up)
        set_group(shoe, f"foot.{s}", 1 - up)
        pieces[f"boot{s}"] = shoe
    heads = make_heads(body, weights, bones, joints, eyes, socket, job, config, None)
    face = heads["head_bare"][0]

    # Malla fina de cada pieza para el horneado.
    pairs = []
    for name, ob in list(pieces.items()) + [("face", face)]:
        fine = copy_of(ob, f"{name}_fine")
        wear.subdivide(fine, {"suit": 2, "face": 1}.get(name, 2))
        if name == "suit":
            suit_relief(fine, joints, zones, spec["relief"])
        if name.startswith("glove"):
            glove_relief(fine, joints, 1 if name.endswith("R") else -1, spec["glove"])
        shade(fine)
        pairs.append([name, ob, fine])
    first = spec["lods"][0]
    for name, ob, _fine in pairs:
        reduce(ob, first["triangles"][name.rstrip("LR") if name[:-1] in ("glove", "boot") else name])
        shade(ob)
        unwrap(ob, charts(ob, joints, name))
    pack([ob for _n, ob, _f in pairs], spec["bake"]["islandMargin"])
    if review:
        for name, ob, fine in pairs:
            fine.hide_render = True
    images = bake_maps([(ob, fine) for _n, ob, fine in pairs], spec["bake"]["size"], spec["bake"], job["out"])
    for _name, _ob, fine in pairs:
        bpy.data.objects.remove(fine, do_unlink=True)
    wear_maps(images, ["suit_primary", "gloves", "boots", "skin"])
    for ob in (body, solid):
        ob.hide_render = True

    turn, at = hang(joints, spec)
    parts = {"body": join(list(pieces.values()), "body"), **{name: join(obs, name) for name, obs in heads.items()}}
    root, arm = armature(joints, bones)
    rig = {"joints": {n: {"head": [round(c, 4) for c in g3(at[n])]} for n in bones}, "hands": {s: hand_frame(at, s, side) for s, _t, side in SIDES}}
    for s, _t, _side in SIDES:
        rig["joints"][f"hand.{s}"]["tail"] = [round(c, 4) for c in g3(at[f"fingerTip.{s}"])]
        rig["joints"][f"shin.{s}"]["tail"] = [round(c, 4) for c in g3(at[f"foot.{s}"])]
        rig["joints"][f"foot.{s}"]["tail"] = [round(c, 4) for c in g3(at[f"toe.{s}"])]
    rig["joints"]["head"]["tail"] = [round(c, 4) for c in g3(at["headTop"])]
    report = {"joints": rig["joints"], "hands": rig["hands"], "lods": {}, "bones": bones, "parents": PARENT}
    for k, lod in enumerate(spec["lods"]):
        level = {}
        for name, ob in parts.items():
            level[name] = copy_of(ob, f"{name}_{k}")
            reduce(level[name], lod["parts"][name])
        for name, ob in level.items():
            bind(ob, arm, bones)
        for name, ob in level.items():
            ob.data.name = name
            parts[name].name = f"{name}_source"
            ob.name = name
        bpy.ops.object.select_all(action="DESELECT")
        for ob in (root, arm, *level.values()):
            ob.select_set(True)
        path = os.path.join(job["out"], f"crew-figure.{lod['name']}.glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_materials="EXPORT", export_image_format="AUTO",
                                  export_extras=True, export_skins=True, export_animations=False, export_def_bones=False, export_rest_position_armature=True, export_tangents=False)
        standing_rest(path, turn, joints, at, rig)
        report["lods"][lod["name"]] = {"file": os.path.basename(path), "triangles": sum(triangles(ob) for ob in level.values()), "parts": {n: triangles(ob) for n, ob in level.items()}}
        if review:
            for ob in parts.values():
                ob.hide_render = True
            for shown in (("head_helmet",), ("head_bare", "cap", "ears")):
                for name, ob in level.items():
                    ob.hide_render = name != "body" and name not in shown
                for tag, eye, look_at, lens in (("front", (1.4, 3.4, 1.4), (0, 0, 0.92), 70), ("back", (-1.6, -3.4, 1.5), (0, 0, 0.92), 70), ("bust", (0.7, 1.5, 1.6), (0, 0, 1.45), 90), ("hand", (1.2, 0.9, 1.1), (0.55, 0.09, 0.95), 110), ("feet", (0.9, 1.4, 0.5), (0.1, 0.05, 0.12), 80)):
                    if k == 0 or tag == "front":
                        look(os.path.join(review, f"{lod['name']}-{shown[0]}-{tag}.png"), at=look_at, eye=eye, lens=lens, size=(800, 1000))
        for name, ob in level.items():
            bpy.data.objects.remove(ob, do_unlink=True)
            parts[name].name = name
    json.dump(report, open(job["figureReport"], "w", encoding="utf-8"), indent=1)
    log("figura", json.dumps(report["lods"]))


main()
