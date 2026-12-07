"""Mecánico de boxes y sus herramientas en GLB (HUD-PIT HP-5 §6.2; ADR-001, RF-SIM-12, RF-STF-07, RF-3D-02, RF-3D-06,
RNF-02, RNF-03, RNF-05, RNF-07, SRS §3.3/§7.3).

Uso (lo lanza build_assets.py crew, con BLENDER_USER_RESOURCES apuntando a la instalación de MPFB de setup_mpfb.py):
  blender -b --python-exit-code 1 --python build_pit_crew.py -- <trabajo.json>

trabajo.json:
  {"shells": "<data/helmet-shells.json>", "config": "<tools/assets/assets.config.json>",
   "helmetBase": "<caché>/helmet-base/<shell>.<lod>.blend", "out": "<carpeta>", "report": "<informe.json>",
   "only": ["figure", "tools"] (opcional), "review": "<carpeta de vistas>" | null}

Figura (una por LOD de assets.config.json crew.figure.lods), sobre build_driver_human.py:
 1. MPFB crea el humano MakeHuman con las macros del piloto (helmet-shells.json driver.macros) y su rig game_engine. El
    código de MPFB (GPL) corre solo aquí; al GLB llegan la malla base hm08 y los pesos, CC0 (SRS §3.3/§7.3).
 2. De pie con los brazos caídos (restArmDir): la postura se hornea en la malla (build_driver_human.bake) y se lleva el
    origen al suelo, entre los pies.
 3. Mono propio: la piel inflada unos milímetros por material (suit_primary arriba, suit_secondary de la rodilla abajo,
    guantes, botas); se quita el cráneo bajo el casco y los ojos.
 4. Casco: la base "F1 Helmet ZhouGuanyu 24" de Miopass (CC-BY 4.0, modificada) ya preparada para los pilotos
    (prepare_helmet_base.py: solo su forma, sin ninguna de sus texturas), reducida y puesta en el centro de la cabeza
    (helmet-shells.json driver.head socketAlong / socketForwardM, como el head_socket del piloto). Ranuras crew_helmet
    (tinte del equipo en three.js) y visor.
 5. Esqueleto de 15 huesos (pit_crew_poses.BONES) con los pesos de MPFB sumados por zona; tras exportar, cada hueso
    queda con rotación de reposo identidad (solo traslación) reescribiendo nodos y matrices inversas de enlace del GLB,
    para que las poses de pit-crew.json (cuaterniones locales en el marco de la figura) se copien tal cual en three.js.
Herramientas (assets.config.json crew.tools.ids), modeladas aquí con primitivas: pistola, gato delantero y trasero,
rueda (con manta en nodo propio), piruleta, pórtico de semáforo (lámparas roja y verde en nodos propios), boquilla y
manguera de repostaje, extintor. Marcos: el de la figura en glTF (X derecha, Y arriba, Z atrás); lo que va en la mano
cuelga hacia -Y desde el agarre (la mano en reposo apunta abajo), la rueda tiene el eje en Z.

Informe: articulaciones medidas (marco glTF), triángulos por LOD y herramienta, poses (pit_crew_poses.build_pose_table
con esas articulaciones). Determinista (RNF-05): sin aleatoriedad.
"""

import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
from common import gltf_from_blender, log, script_args  # noqa: E402
import build_driver_human as human  # noqa: E402
import pit_crew_poses  # noqa: E402

BONES = pit_crew_poses.BONES
PARENT = pit_crew_poses.PARENT
SIDES = (("L", "l", -1), ("R", "r", 1))   # nuestro sufijo, el de MPFB, signo en X (Blender: la figura mira a +Y)

MATERIALS = {
    "suit_primary": ("#FFFFFF", 0.8, 0.0),
    "suit_secondary": ("#FFFFFF", 0.8, 0.0),
    "gloves": ("#FFFFFF", 0.85, 0.0),
    "boots": ("#FFFFFF", 0.6, 0.0),
    "crew_helmet": ("#FFFFFF", 0.3, 0.0),
    "visor": ("#15181C", 0.08, 0.2),
    # Herramientas (color fijo; el compuesto de la rueda lo pone three.js en tyre_band).
    "tool_metal": ("#9A9DA3", 0.35, 0.9),
    "tool_dark": ("#202226", 0.6, 0.1),
    "tool_gold": ("#C8A24A", 0.4, 0.6),
    "tyre": ("#141414", 0.9, 0.0),
    "tyre_band": ("#E8E4D8", 0.6, 0.0),
    "rim": ("#2A2C30", 0.45, 0.7),
    "blanket": ("#1E2A44", 0.85, 0.0),
    "lollipop_face": ("#F3F1E9", 0.6, 0.0),
    "lollipop_ring": ("#1E2A44", 0.6, 0.0),
    "lamp_red": ("#E10600", 0.3, 0.0),
    "lamp_green": ("#2BD14A", 0.3, 0.0),
    "extinguisher": ("#C8102E", 0.45, 0.2),
    "hose": ("#111214", 0.7, 0.0),
}
EMISSIVE = {"lamp_red": 6.0, "lamp_green": 6.0}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    colour, rough, metal = MATERIALS[name]
    mat = bpy.data.materials.new(name)
    mat["overcutSlot"] = name   # extras distintos: gltf-transform no funde ranuras iguales
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    rgb = [srgb_to_linear(int(colour[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if name in EMISSIVE:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = EMISSIVE[name]
    return mat


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def mpfb_target(name):
    """Hueso de MPFB game_engine -> hueso de los 15 (por prefijo; lo que no se reconoce va a la pelvis)."""
    for ours, theirs, _ in SIDES:
        if name.endswith(f"_{theirs}"):
            stem = name[: -len(theirs) - 1]
            if stem.startswith("clavicle"):
                return "chest"
            if stem.startswith("upperarm"):
                return f"upperArm.{ours}"
            if stem.startswith("lowerarm"):
                return f"foreArm.{ours}"
            if stem.startswith(("hand", "thumb", "index", "middle", "ring", "pinky")):
                return f"hand.{ours}"
            if stem.startswith("thigh"):
                return f"thigh.{ours}"
            if stem.startswith(("calf", "foot", "ball")):
                return f"shin.{ours}"
            if stem.startswith(("eye", "lid", "brow", "cheek", "lip", "ear")):
                return "head"
    if name.startswith(("neck", "head", "jaw", "tongue", "eye", "teeth")):
        return "head"
    if name.startswith("spine_03"):
        return "chest"
    if name.startswith("spine"):
        return "spine"
    return "pelvis"


# ------------------------------------------------------------------------------------------------ figura

def stand(rig, figure):
    """Brazos caídos: upperarm, lowerarm y hand alineados con restArmDir (en espejo a la izquierda)."""
    pbs = rig.pose.bones
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"
    human.update()
    d = figure["restArmDir"]
    for _ours, theirs, s in SIDES:
        direction = Vector((s * d[0], d[1], d[2])).normalized()
        for name in (f"upperarm_{theirs}", f"lowerarm_{theirs}", f"hand_{theirs}"):
            if name in pbs:
                human.aim(pbs[name], direction)


def measure_joints(rig, offset):
    """Cabezas y colas de los 15 huesos (Blender, ya con el origen en el suelo)."""
    b = rig.data.bones

    def head(name):
        return b[name].head_local + offset

    def tail(name):
        return b[name].tail_local + offset

    j = {"root": {"head": Vector((0, 0, 0))}, "pelvis": {"head": head("pelvis")}, "spine": {"head": head("spine_01")},
         "chest": {"head": head("spine_03")}, "head": {"head": head("neck_01"), "tail": tail("head")}}
    for ours, theirs, _ in SIDES:
        hand_tail = tail(f"middle_03_{theirs}") if f"middle_03_{theirs}" in b else tail(f"hand_{theirs}")
        j[f"upperArm.{ours}"] = {"head": head(f"upperarm_{theirs}")}
        j[f"foreArm.{ours}"] = {"head": head(f"lowerarm_{theirs}")}
        j[f"hand.{ours}"] = {"head": head(f"hand_{theirs}"), "tail": hand_tail}
        j[f"thigh.{ours}"] = {"head": head(f"thigh_{theirs}")}
        j[f"shin.{ours}"] = {"head": head(f"calf_{theirs}"), "tail": head(f"foot_{theirs}")}
    return j


def bone_tail(joints, bone):
    """Cola de un hueso en el esqueleto nuevo: la cabeza de su hijo principal o su cola medida."""
    child = {"root": "pelvis", "pelvis": "spine", "spine": "chest", "chest": "head", "upperArm.L": "foreArm.L", "upperArm.R": "foreArm.R",
             "foreArm.L": "hand.L", "foreArm.R": "hand.R", "thigh.L": "shin.L", "thigh.R": "shin.R"}.get(bone)
    if child:
        return joints[child]["head"]
    return joints[bone]["tail"]


def classify_faces(body, groups_by_index, figure, neck_z):
    """Material por cara según el hueso dominante (pesos de MPFB ya mapeados a los 15) y la altura."""
    slot = {}
    drop = set()
    boots_below = figure["bootsBelowM"]
    cull_above = neck_z + figure["cullHeadAboveNeckM"]
    mesh = body.data
    for poly in mesh.polygons:
        acc = {}
        for vi in poly.vertices:
            for g in mesh.vertices[vi].groups:
                target = groups_by_index.get(g.group)
                if target:
                    acc[target] = acc.get(target, 0) + g.weight
        dom = max(sorted(acc), key=lambda k: acc[k]) if acc else "pelvis"
        z = poly.center.z
        if dom == "head" and z > cull_above:
            drop.add(poly.index)
            continue
        if dom.startswith("hand"):
            slot[poly.index] = "gloves"
        elif dom.startswith("shin"):
            slot[poly.index] = "boots" if z < boots_below else "suit_secondary"
        else:
            slot[poly.index] = "suit_primary"
    return slot, drop


def build_figure(job, lod):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shells = json.load(open(job["shells"], encoding="utf-8"))
    config = json.load(open(job["config"], encoding="utf-8"))["crew"]
    driver = shells["driver"]
    figure = config["figure"]
    body, rig = human.create_human(driver, {})
    stand(rig, figure)
    eyes = human.bake(body, rig)
    # Ojos fuera (los tapa la visera).
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    eye_verts = [bm.verts[v.index] for v in body.data.vertices if any(g.group in eyes for g in v.groups)]
    bmesh.ops.delete(bm, geom=eye_verts, context="VERTS")
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    # Origen en el suelo.
    lowest = min(v.co.z for v in body.data.vertices)
    offset = Vector((0, 0, -lowest))
    body.data.transform(Matrix.Translation(offset))
    body.data.update()
    joints = measure_joints(rig, offset)
    hb = rig.data.bones["head"]
    head_up = (hb.tail_local - hb.head_local).normalized()
    fwd = Vector((0, 1, 0))
    fwd = (fwd - head_up * fwd.dot(head_up)).normalized()
    socket = hb.head_local + offset + (hb.tail_local - hb.head_local) * driver["head"]["socketAlong"] + fwd * driver["head"]["socketForwardM"]
    neck_z = joints["head"]["head"].z

    # Pesos de MPFB -> 15 grupos (máx. maxInfluences, normalizados), antes de tocar la malla.
    rig_bones = {b.name for b in rig.data.bones}
    names = {g.index: g.name for g in body.vertex_groups}
    groups_by_index = {i: mpfb_target(n) for i, n in names.items() if n in rig_bones}
    slot, drop = classify_faces(body, groups_by_index, figure, neck_z)
    max_inf = driver["skin"]["maxInfluences"]
    min_w = driver["skin"]["minWeight"]
    weights = []
    for v in body.data.vertices:
        acc = {}
        for g in v.groups:
            target = groups_by_index.get(g.group)
            if target and g.weight > 0:
                acc[target] = acc.get(target, 0) + g.weight
        items = sorted(acc.items(), key=lambda kv: (-kv[1], kv[0]))[:max_inf]
        items = [(k, w) for k, w in items if w >= min_w] or [("pelvis", 1.0)]
        total = sum(w for _, w in items)
        weights.append([(k, w / total) for k, w in items])
    for g in list(body.vertex_groups):
        body.vertex_groups.remove(g)
    new_groups = {n: body.vertex_groups.new(name=n) for n in BONES}
    for i, ws in enumerate(weights):
        for k, w in ws:
            new_groups[k].add([i], w, "REPLACE")
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    bpy.data.objects.remove(rig, do_unlink=True)

    # Materiales, cráneo fuera e inflado del mono.
    names_m = list(MATERIALS)
    body.data.materials.clear()
    used = ["suit_primary", "suit_secondary", "gloves", "boots"]
    for n in used:
        body.data.materials.append(material(n))
    for poly in body.data.polygons:
        poly.material_index = used.index(slot.get(poly.index, "suit_primary"))
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in sorted(drop)], context="FACES_ONLY")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    offsets = figure["suitOffsetM"]
    per_vert = [0.0] * len(body.data.vertices)
    for poly in body.data.polygons:
        o = offsets.get(used[poly.material_index], 0.0)
        for vi in poly.vertices:
            per_vert[vi] = max(per_vert[vi], o)
    normals = [v.normal.copy() for v in body.data.vertices]
    for i, v in enumerate(body.data.vertices):
        v.co += normals[i] * per_vert[i]
    body.data.update()
    del names_m

    # Reducir el cuerpo a su presupuesto (Decimate conserva grupos y materiales).
    target = lod["bodyTriangles"]
    tris = triangles(body)
    if tris > target:
        dec = body.modifiers.new("dec", "DECIMATE")
        dec.ratio = target / tris
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier="dec")

    # Casco de la base de Miopass (CC-BY 4.0, modificada), reducido, en el centro de la cabeza y pegado a `head`.
    helmet = load_helmet(job["helmetBase"], config["helmet"], lod["helmetTriangles"])
    helmet.data.transform(Matrix.Translation(socket))
    hg = helmet.vertex_groups.new(name="head")
    hg.add(list(range(len(helmet.data.vertices))), 1.0, "REPLACE")
    for n in BONES:
        if n != "head":
            helmet.vertex_groups.new(name=n)
    bpy.ops.object.select_all(action="DESELECT")
    helmet.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    for key in list(body.keys()):
        del body[key]
    body.name = body.data.name = "crew_body"
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.shade_smooth()

    # Esqueleto nuevo de 15 huesos.
    arm_data = bpy.data.armatures.new("crew_rig")
    arm = bpy.data.objects.new("crew_rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for n in BONES:
        eb = arm_data.edit_bones.new(n)
        eb.head = joints[n]["head"]
        t = bone_tail(joints, n)
        if (t - eb.head).length < 0.02:
            t = eb.head + Vector((0, 0, 0.08))
        eb.tail = t
        eb.roll = 0.0
    for n in BONES:
        if PARENT[n]:
            arm_data.edit_bones[n].parent = arm_data.edit_bones[PARENT[n]]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = arm
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    root = bpy.data.objects.new("crew", None)
    bpy.context.scene.collection.objects.link(root)
    arm.parent = root
    root["overcutRig"] = json.dumps({"bones": BONES, "parents": PARENT})
    g = lambda v: [round(c, 4) for c in gltf_from_blender(*v)]   # noqa: E731
    joints_gltf = {n: {k: g(v) for k, v in joints[n].items()} for n in BONES}
    return {"root": root, "arm": arm, "body": body, "joints": joints_gltf, "triangles": triangles(body)}


def load_helmet(path, spec, target):
    if not os.path.exists(path):
        raise SystemExit(f"falta la base del casco {path}: build_assets.py helmets la prepara (prepare_helmet_base.py)")
    with bpy.data.libraries.load(path, link=False) as (_src, dst):
        dst.collections = ["helmet"]
    coll = dst.collections[0]
    bpy.context.scene.collection.children.link(coll)
    keep = [ob for ob in coll.objects if ob.type == "MESH" and ob.name.split(".")[0] in spec["keepParts"]]
    if not keep:
        raise SystemExit(f"{path}: no hay ninguna pieza de {spec['keepParts']}")
    for ob in keep:
        visor = ob.name.split(".")[0] in spec["visorParts"]
        ob.data = ob.data.copy()
        ob.data.materials.clear()
        ob.data.materials.append(material("visor" if visor else "crew_helmet"))
        for poly in ob.data.polygons:
            poly.material_index = 0
        mw = ob.matrix_world.copy()
        ob.parent = None
        ob.matrix_world = mw
    for ob in list(coll.objects):
        if ob not in keep:
            bpy.data.objects.remove(ob, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in keep:
        bpy.context.scene.collection.objects.link(ob)
        coll.objects.unlink(ob)
        ob.select_set(True)
    bpy.context.view_layer.objects.active = keep[0]
    bpy.ops.object.join()
    helmet = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.data.collections.remove(coll)
    tris = triangles(helmet)
    if tris > target:
        dec = helmet.modifiers.new("dec", "DECIMATE")
        dec.ratio = target / tris
        bpy.ops.object.modifier_apply(modifier="dec")
    helmet.name = "crew_helmet"
    return helmet


def export_figure(built, path):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in (built["root"], built["arm"], built["body"]):
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                              export_materials="EXPORT", export_extras=True, export_skins=True, export_animations=False,
                              export_def_bones=False, export_rest_position_armature=True)
    identity_rest(path)


# ------------------------------------------------------------------------------------------------ GLB: reposo identidad

def mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def trs_matrix(node):
    t = node.get("translation", [0, 0, 0])
    x, y, z, w = node.get("rotation", [0, 0, 0, 1])
    s = node.get("scale", [1, 1, 1])
    if "matrix" in node:
        m = node["matrix"]
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    r = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
         [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[r[0][0] * s[0], r[0][1] * s[1], r[0][2] * s[2], t[0]], [r[1][0] * s[0], r[1][1] * s[1], r[1][2] * s[2], t[1]],
            [r[2][0] * s[0], r[2][1] * s[1], r[2][2] * s[2], t[2]], [0, 0, 0, 1]]


def mat_inv_affine(m):
    """Inversa de una afín 4x4 (rotación-escala 3x3 + traslación)."""
    a = [row[:3] for row in m[:3]]
    det = (a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
           + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]))
    inv = [[(a[(j + 1) % 3][(i + 1) % 3] * a[(j + 2) % 3][(i + 2) % 3] - a[(j + 1) % 3][(i + 2) % 3] * a[(j + 2) % 3][(i + 1) % 3]) / det
            for j in range(3)] for i in range(3)]
    t = [m[0][3], m[1][3], m[2][3]]
    ti = [-sum(inv[i][k] * t[k] for k in range(3)) for i in range(3)]
    return [inv[0] + [ti[0]], inv[1] + [ti[1]], inv[2] + [ti[2]], [0, 0, 0, 1]]


def identity_rest(path):
    """Reescribe el GLB para que cada articulación tenga rotación y escala identidad en reposo (solo traslación), con
    sus matrices inversas de enlace ajustadas (IBM'_j = T(-p_j) · W_j · IBM_j): la malla en reposo no cambia y un
    cuaternión local de pit-crew.json gira el hueso sobre su articulación en el marco de la figura."""
    raw = open(path, "rb").read()
    magic, version, _length = struct.unpack_from("<III", raw, 0)
    jlen, jtype = struct.unpack_from("<II", raw, 12)
    gltf = json.loads(raw[20:20 + jlen])
    boff = 20 + jlen
    blen, _btype = struct.unpack_from("<II", raw, boff)
    bin_data = bytearray(raw[boff + 8:boff + 8 + blen])
    nodes = gltf["nodes"]
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i

    cache = {}

    def world(i):
        if i in cache:
            return cache[i]
        m = trs_matrix(nodes[i])
        if i in parent:
            m = mat_mul(world(parent[i]), m)
        cache[i] = m
        return m

    def depth(i):
        d = 0
        while i in parent:
            i = parent[i]
            d += 1
        return d

    skin = gltf["skins"][0]
    joints = skin["joints"]
    old_world = {j: world(j) for j in joints}
    acc = gltf["accessors"][skin["inverseBindMatrices"]]
    view = gltf["bufferViews"][acc["bufferView"]]
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    ibm = []
    for k in range(len(joints)):
        vals = struct.unpack_from("<16f", bin_data, start + 64 * k)
        ibm.append([[vals[c * 4 + r] for c in range(4)] for r in range(4)])
    new_world = {}
    for j in sorted(joints, key=depth):
        p = [old_world[j][0][3], old_world[j][1][3], old_world[j][2][3]]
        target = [[1, 0, 0, p[0]], [0, 1, 0, p[1]], [0, 0, 1, p[2]], [0, 0, 0, 1]]
        pw = new_world.get(parent[j]) if j in parent and parent[j] in new_world else (world(parent[j]) if j in parent else None)
        local = mat_mul(mat_inv_affine(pw), target) if pw is not None else target
        node = nodes[j]
        for key in ("matrix", "rotation", "scale"):
            node.pop(key, None)
        node["translation"] = [local[0][3], local[1][3], local[2][3]]
        rot = [[local[r][c] for c in range(3)] for r in range(3)]
        if any(abs(rot[r][c] - (1 if r == c else 0)) > 1e-5 for r in range(3) for c in range(3)):
            raise SystemExit(f"{path}: el padre de la articulación {node.get('name')} no es una traslación pura")
        new_world[j] = target
    for k, j in enumerate(joints):
        new_ibm = mat_mul(mat_inv_affine(new_world[j]), mat_mul(old_world[j], ibm[k]))
        struct.pack_into("<16f", bin_data, start + 64 * k, *[new_ibm[r][c] for c in range(4) for r in range(4)])
    text = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    text += b" " * ((4 - len(text) % 4) % 4)
    out = struct.pack("<III", magic, version, 12 + 8 + len(text) + 8 + len(bin_data))
    out += struct.pack("<II", len(text), jtype) + text + struct.pack("<II", len(bin_data), 0x004E4942) + bytes(bin_data)
    open(path, "wb").write(out)


# ------------------------------------------------------------------------------------------------ herramientas

def _object(name, bm, mats):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(material(m))
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def cylinder(name, mat, radius, depth, segments=16, at=(0, 0, 0), axis="Z", radius2=None):
    """Cilindro (o cono con radius2) centrado en `at`, con el eje en X, Y o Z (Blender)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=radius, radius2=radius if radius2 is None else radius2, depth=depth)
    rot = {"X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "Z": Matrix.Identity(4)}[axis]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(at)) @ rot, verts=bm.verts)
    return _object(name, bm, [mat])


def box(name, mat, size, at=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(at)) @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    return _object(name, bm, [mat])


def tube(name, mat, a, b, radius, segments=8):
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = cylinder(name, mat, radius, d.length, segments)
    ob.data.transform(Matrix.Translation((a + b) / 2) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())
    return ob


def ring(name, mat, r_in, r_out, width, at, segments=24, axis="Y"):
    """Anillo plano (corona) de grosor `width`, con el eje en Y (Blender, = Z de glTF) o en Z."""
    bm = bmesh.new()
    outer = bmesh.ops.create_circle(bm, cap_ends=False, segments=segments, radius=r_out)["verts"]
    inner = bmesh.ops.create_circle(bm, cap_ends=False, segments=segments, radius=r_in)["verts"]
    for k in range(segments):
        bm.faces.new((outer[k], outer[(k + 1) % segments], inner[(k + 1) % segments], inner[k]))
    geom = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    bmesh.ops.translate(bm, verts=[e for e in geom["geom"] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, width))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    turn = Matrix.Rotation(math.pi / 2, 4, "X") if axis == "Y" else Matrix.Identity(4)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(at)) @ turn @ Matrix.Translation((0, 0, -width / 2)), verts=bm.verts)
    return _object(name, bm, [mat])


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def build_tool(tool_id, spec):
    """Una herramienta: lista de objetos (cada uno un nodo del GLB) bajo un vacío raíz con el nombre de la herramienta."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = []
    if tool_id == "gun":
        # Agarre en el origen; el cuerpo cuelga hacia -Z (Blender) = -Y glTF, como la mano en reposo.
        parts.append(join([cylinder("gun_body", "tool_metal", 0.034, 0.2, 14, (0, 0.02, -0.12)),
                           cylinder("gun_socket", "tool_dark", 0.027, 0.07, 12, (0, 0.02, -0.255)),
                           box("gun_grip", "tool_dark", (0.03, 0.05, 0.11), (0, -0.02, -0.04)),
                           tube("gun_hose", "hose", (0, -0.04, -0.06), (0, -0.25, 0.2), 0.012, 8)], "gun"))
    elif tool_id in ("jackFront", "jackRear"):
        reach, top = (0.85, 0.9) if tool_id == "jackFront" else (0.65, 0.85)
        parts.append(join([box("jack_cradle", "tool_gold", (0.36, 0.14, 0.09), (0, 0, 0.08)),
                           box("jack_base", "tool_dark", (0.3, 0.32, 0.05), (0, -0.12, 0.03)),
                           cylinder("jack_wheel_l", "tool_dark", 0.04, 0.03, 10, (-0.13, -0.22, 0.04), "X"),
                           cylinder("jack_wheel_r", "tool_dark", 0.04, 0.03, 10, (0.13, -0.22, 0.04), "X"),
                           tube("jack_handle", "tool_metal", (0, -0.15, 0.08), (0, -reach, top), 0.018, 10),
                           tube("jack_bar", "tool_dark", (-0.16, -reach, top), (0.16, -reach, top), 0.02, 8)], tool_id))
    elif tool_id == "wheel":
        r, w = spec["wheelNominalRadiusM"], spec["wheelNominalWidthM"]
        # Eje en Y (Blender) = Z de glTF: el eje lateral del coche en three.js.
        parts.append(join([cylinder("tyre", "tyre", r, w, 28, (0, 0, 0), "Y"),
                           cylinder("rim", "rim", r * 0.62, w * 1.02, 20, (0, 0, 0), "Y"),
                           ring("band_out", "tyre_band", r * 0.8, r * 0.88, 0.006, (0, w / 2 + 0.003, 0)),
                           ring("band_in", "tyre_band", r * 0.8, r * 0.88, 0.006, (0, -w / 2 - 0.003, 0))], "wheel_tyre"))
        blanket = cylinder("blanket", "blanket", r * 1.025, w * 0.92, 28, (0, 0, 0), "Y")
        parts.append(blanket)
    elif tool_id == "lollipop":
        parts.append(join([tube("lollipop_pole", "tool_dark", (0, 0, 0.05), (0, 0, -1.35), 0.014, 8),
                           cylinder("lollipop_disc", "lollipop_face", 0.17, 0.012, 24, (0, 0, -1.42)),
                           ring("lollipop_rim", "lollipop_ring", 0.15, 0.175, 0.016, (0, 0, -1.42), axis="Z")], "lollipop"))
    elif tool_id == "lightsGantry":
        parts.append(join([box("gantry_bar", "tool_dark", (1.5, 0.08, 0.08), (0, 0, 0.18)),
                           box("gantry_housing", "tool_dark", (0.5, 0.12, 0.2), (0, 0, 0)),
                           tube("gantry_post", "tool_dark", (0.75, 0, 0.18), (0.75, 0, -2.1), 0.03, 8)], "gantry_frame"))
        parts.append(cylinder("lamp_red", "lamp_red", 0.06, 0.03, 16, (-0.12, 0.065, 0), "Y"))
        parts.append(cylinder("lamp_green", "lamp_green", 0.06, 0.03, 16, (0.12, 0.065, 0), "Y"))
    elif tool_id == "refuelNozzle":
        parts.append(join([cylinder("nozzle_body", "tool_metal", 0.055, 0.3, 16, (0, 0.03, -0.17)),
                           cylinder("nozzle_tip", "tool_gold", 0.035, 0.08, 12, (0, 0.03, -0.36)),
                           box("nozzle_handle", "tool_dark", (0.2, 0.03, 0.03), (0, 0.03, -0.05)),
                           tube("nozzle_hose", "hose", (0, 0.03, 0.0), (0, -0.4, 0.25), 0.03, 10)], "refuelNozzle"))
    elif tool_id == "refuelHose":
        pts = [(0, 0, 0), (0, -0.05, -0.5), (0, -0.25, -0.85), (0, -0.7, -0.92), (0, -1.5, -0.92)]
        parts.append(join([tube(f"hose_{k}", "hose", pts[k], pts[k + 1], 0.035, 10) for k in range(len(pts) - 1)], "refuelHose"))
    elif tool_id == "extinguisher":
        parts.append(join([cylinder("ext_body", "extinguisher", 0.075, 0.42, 16, (0, 0, -0.27)),
                           cylinder("ext_head", "tool_dark", 0.03, 0.06, 10, (0, 0, -0.03)),
                           tube("ext_nozzle", "hose", (0, 0, -0.04), (0, 0.18, -0.12), 0.012, 8)], "extinguisher"))
    else:
        raise SystemExit(f"herramienta desconocida: {tool_id}")
    root = bpy.data.objects.new(tool_id, None)
    bpy.context.scene.collection.objects.link(root)
    for p in parts:
        p.parent = root
    return root, parts


def export_tool(root, parts, path):
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for p in parts:
        p.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                              export_materials="EXPORT", export_extras=True, export_animations=False)


# ------------------------------------------------------------------------------------------------ revisión

def review_render(path, figure_glb):
    """Vista de revisión: la figura en reposo, de frente y de lado (EEVEE), para el README y la revisión humana."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=figure_glb)
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.rotation_euler = (0.8, 0.2, 0.6)
    scene.collection.objects.link(sun)
    scene.render.resolution_x, scene.render.resolution_y = 640, 720
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    for name, loc, rot in (("front", (0, 3.4, 1.0), (math.radians(88), 0, math.radians(180))), ("side", (3.4, 0, 1.0), (math.radians(88), 0, math.radians(90)))):
        cam.location = loc
        cam.rotation_euler = rot
        scene.render.filepath = f"{path}-{name}.png"
        bpy.ops.render.render(write_still=True)


def main():
    job = json.load(open(script_args()[0], encoding="utf-8"))
    config = json.load(open(job["config"], encoding="utf-8"))["crew"]
    only = set(job.get("only") or ["figure", "tools"])
    os.makedirs(job["out"], exist_ok=True)
    report = {"figure": None, "tools": {}}
    if "figure" in only:
        report["figure"] = {"lods": {}, "joints": None}
        for lod in config["figure"]["lods"]:
            built = build_figure(job, lod)
            path = os.path.join(job["out"], f"crew-figure.{lod['name']}.glb")
            export_figure(built, path)
            report["figure"]["lods"][lod["name"]] = {"file": os.path.basename(path), "triangles": built["triangles"]}
            if lod["name"] == "lod0":
                report["figure"]["joints"] = built["joints"]
            log("mecánico", lod["name"], built["triangles"], "triángulos")
        joints = report["figure"]["joints"]
        report["poses"] = pit_crew_poses.build_pose_table(config["poses"], joints, config["figure"]["contact"])
        if job.get("review"):
            os.makedirs(job["review"], exist_ok=True)
            review_render(os.path.join(job["review"], "crew-figure"), os.path.join(job["out"], "crew-figure.lod0.glb"))
    if "tools" in only:
        for tool_id in config["tools"]["ids"]:
            root, parts = build_tool(tool_id, config["tools"])
            path = os.path.join(job["out"], f"crew-tool-{tool_id}.glb")
            export_tool(root, parts, path)
            report["tools"][tool_id] = {"file": os.path.basename(path), "triangles": sum(triangles(p) for p in parts)}
            log("herramienta", tool_id, report["tools"][tool_id]["triangles"], "triángulos")
    with open(job["report"], "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=1)


if __name__ == "__main__":
    main()
