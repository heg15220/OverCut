"""Piloto genérico sentado con mono (ADR-001, RF-3D-02, RF-3D-05, RNF-03, RNF-07, SRS §6).

Uso (lo lanza build_assets.py helmets):
  blender -b --python build_driver.py -- <data/helmet-shells.json> <carpeta de salida> <informe.json> [--thumbs <carpeta>]

Un cuerpo por época de carcasa (postura, distancia al volante y HANS cambian por época; datos en
helmet-shells.json `driver`). Geometría propia: un esqueleto de puntos con radios convertido en malla con el
modificador Skin y suavizado con Subdivision; ninguna malla de terceros. Origen en el punto H (cadera), morro a -Z
e Y arriba en el GLB (convención de los coches, tools/assets/README.md). Un vacío `head_socket` marca dónde va el
origen del casco (centro de la cabeza, sin giro).

Materiales: suit_primary, suit_secondary y suit_accent en blanco para que three.js los tiña con los colores del
equipo; gloves y boots también tintables; balaclava, hans (fibra de carbono) y belts fijos.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import gltf_from_blender, log, script_args  # noqa: E402
from helmet_geometry import Shell, hans_post_tips  # noqa: E402

D2R = math.pi / 180

MATERIALS = {
    "suit_primary": ("#FFFFFF", 0.75),
    "suit_secondary": ("#FFFFFF", 0.75),
    "suit_accent": ("#FFFFFF", 0.7),
    "gloves": ("#FFFFFF", 0.8),
    "boots": ("#FFFFFF", 0.6),
    "balaclava": ("#D8D8D8", 0.9),
    "hans": ("#1B1B1D", 0.35),
}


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


def skin_object(name, points, edges, radii, collection):
    """Malla de piel: points [Vector], edges [(i, j)], radii [(rx, ry)]. Devuelve el objeto con Skin aplicado."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in points], edges, [])
    ob = bpy.data.objects.new(name, mesh)
    collection.objects.link(ob)
    skin = ob.modifiers.new("skin", "SKIN")
    skin.use_smooth_shade = True
    for i, r in enumerate(radii):
        mesh.skin_vertices[0].data[i].radius = r
    mesh.skin_vertices[0].data[0].use_root = True
    return ob


def two_bone(a, target, l1, l2, pole):
    d = target - a
    dist = min(d.length, (l1 + l2) * 0.999)
    dn = d.normalized()
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    ang = math.acos(max(-1, min(1, cos_a)))
    side = (pole - dn * pole.dot(dn)).normalized()
    elbow = a + dn * (l1 * math.cos(ang)) + side * (l1 * math.sin(ang))
    wrist = elbow + (a + dn * dist - elbow).normalized() * l2
    return elbow, wrist


def build_body(driver, era, shell, lod, collection):
    seg, rad = driver["segments"], driver["radii"]
    sb = era["seatBackDeg"] * D2R
    up = Vector((0, -math.sin(sb), math.cos(sb)))          # eje del tronco, inclinado hacia atrás
    back = Vector((0, -math.cos(sb), -math.sin(sb)))
    H = Vector((0, 0, 0))
    pelvis = H + up * 0.05 + back * 0.02
    waist = H + up * 0.18
    chest = H + up * 0.33
    upper = H + up * (seg["spineM"] - 0.05)
    neck_base = H + up * seg["spineM"]
    head_axis_angle = max(sb - era["headPitchDeg"] * D2R, 4 * D2R)
    head_up = Vector((0, -math.sin(head_axis_angle), math.cos(head_axis_angle)))
    socket = neck_base + head_up * (seg["neckM"] + 0.06)
    parts = {}

    # Tronco (mono, color principal; laterales y cuello se recolorean por zonas al final).
    torso_pts = [pelvis, waist, chest, upper, neck_base + up * 0.005]
    torso_r = [(rad["pelvisM"], rad["pelvisM"] * 0.72), (rad["waistM"], rad["waistM"] * 0.72), (rad["chestM"], rad["chestM"] * 0.7),
               (rad["chestM"] * 0.95, rad["chestM"] * 0.62), (rad["neckM"] * 1.15, rad["neckM"])]
    sh_l = upper + Vector((-seg["shoulderHalfM"], 0, 0)) - up * 0.02
    sh_r = upper + Vector((seg["shoulderHalfM"], 0, 0)) - up * 0.02
    pts = torso_pts + [sh_l, sh_r]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (3, 5), (3, 6)]
    radii = torso_r + [(rad["shoulderM"], rad["shoulderM"])] * 2
    parts["torso"] = (skin_object("torso", pts, edges, radii, collection), "suit_primary")

    # Brazos hasta el volante (IK de dos huesos con el codo hacia fuera y abajo).
    wheel = Vector(era["wheelCentre"])
    grip_half = driver["wheel"]["gripHalfM"]
    tilt = driver["wheel"]["gripTiltDeg"] * D2R
    for side, sh in ((-1, sh_l), (1, sh_r)):
        grip = wheel + Vector((side * grip_half, 0, -0.01))
        wrist_target = grip + Vector((side * 0.012, -seg["handM"] * 0.55, -0.015))
        pole = Vector((side * 0.45, -0.15, -0.88))
        elbow, wrist = two_bone(sh, wrist_target, seg["upperArmM"], seg["forearmM"], pole)
        arm_pts = [sh, sh.lerp(elbow, 0.5), elbow, elbow.lerp(wrist, 0.55), wrist]
        arm_r = [(rad["shoulderM"], rad["shoulderM"]), (rad["upperArmM"], rad["upperArmM"]), (rad["elbowM"], rad["elbowM"]),
                 (rad["elbowM"] * 0.95, rad["elbowM"] * 0.95), (rad["wristM"], rad["wristM"])]
        parts[f"arm_{'l' if side < 0 else 'r'}"] = (skin_object("arm", arm_pts, [(0, 1), (1, 2), (2, 3), (3, 4)], arm_r, collection), "suit_secondary")
        knuckles = grip + Vector((0, 0.01, 0.02 * math.cos(tilt)))
        glove_pts = [wrist, wrist.lerp(grip, 0.5), grip, knuckles]
        glove_r = [(rad["wristM"] * 1.05, rad["wristM"] * 1.05), (rad["handM"], rad["handM"] * 0.7), (rad["handM"] * 0.95, rad["handM"] * 0.75), (rad["handM"] * 0.6, rad["handM"] * 0.6)]
        parts[f"glove_{'l' if side < 0 else 'r'}"] = (skin_object("glove", glove_pts, [(0, 1), (1, 2), (2, 3)], glove_r, collection), "gloves")

    # Piernas estiradas hacia los pedales.
    for side in (-1, 1):
        hip = H + Vector((side * 0.085, -0.05, 0.03))
        lift = era["kneeLift"]
        knee = hip + Vector((0, math.sqrt(max(seg["thighM"] ** 2 - lift ** 2, 0.01)), lift))
        drop = knee.z - 0.07
        ankle = knee + Vector((side * -0.01, math.sqrt(max(seg["shinM"] ** 2 - drop ** 2, 0.01)), -drop))
        leg_pts = [hip, hip.lerp(knee, 0.5), knee, knee.lerp(ankle, 0.5), ankle]
        leg_r = [(rad["thighM"], rad["thighM"]), (rad["thighM"] * 0.85, rad["thighM"] * 0.85), (rad["kneeM"], rad["kneeM"]),
                 (rad["kneeM"] * 0.85, rad["kneeM"] * 0.85), (rad["ankleM"], rad["ankleM"])]
        parts[f"leg_{'l' if side < 0 else 'r'}"] = (skin_object("leg", leg_pts, [(0, 1), (1, 2), (2, 3), (3, 4)], leg_r, collection), "suit_primary")
        toe = ankle + Vector((0, 0.13, 0.07))
        foot_pts = [ankle - Vector((0, 0.03, 0.0)), ankle + Vector((0, 0.03, 0.01)), toe]
        foot_r = [(rad["ankleM"] * 1.05, rad["ankleM"] * 1.05), (rad["footM"], rad["footM"] * 0.8), (rad["footM"] * 0.75, rad["footM"] * 0.6)]
        parts[f"boot_{'l' if side < 0 else 'r'}"] = (skin_object("boot", foot_pts, [(0, 1), (1, 2)], foot_r, collection), "boots")

    # Cuello y cabeza con verdugo (se ve por la visera y entre el casco y el mono).
    head = [neck_base - up * 0.02, neck_base + head_up * seg["neckM"] * 0.6, socket - head_up * 0.02, socket + head_up * 0.04]
    head_r = [(rad["neckM"], rad["neckM"]), (rad["neckM"], rad["neckM"]), (rad["headM"] * 0.92, rad["headM"]), (rad["headM"] * 0.8, rad["headM"] * 0.85)]
    parts["head"] = (skin_object("head", head, [(0, 1), (1, 2), (2, 3)], head_r, collection), "balaclava")

    if era["hans"]:
        hc = driver["hansCollar"]
        yoke = hc["yokeHalfM"]
        base = neck_base + up * 0.02
        right = Vector((1, 0, 0))
        fwd = -back
        # Collarín sobre los hombros: brazos delanteros sobre el pecho, yugo por encima de los trapecios y placa
        # trasera que sube detrás del cuello hasta los anclajes de las correas.
        pts = [base + fwd * 0.135 - up * 0.12 - right * 0.075, base + fwd * 0.05 - right * yoke + up * 0.01,
               base + back * 0.07 - right * 0.07, base + back * 0.095, base + back * 0.07 + right * 0.07,
               base + fwd * 0.05 + right * yoke + up * 0.01, base + fwd * 0.135 - up * 0.12 + right * 0.075,
               base + back * 0.1 + up * hc["backHeightM"]]
        r = (hc["thicknessM"], hc["thicknessM"] * 0.6)
        parts["hans"] = (skin_object("hans", pts, [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (3, 7)], [r] * 8, collection), "hans")
        tips = [socket + Vector(p) for p in hans_post_tips(shell)]
        anchor = base + back * 0.1 + up * hc["backHeightM"] * 0.85
        for k, tip in enumerate(tips):
            start = anchor + right * (0.03 if tip.x > 0 else -0.03)
            parts[f"tether_{k}"] = (skin_object("tether", [start, start.lerp(tip, 0.5), tip], [(0, 1), (1, 2)], [(0.006, 0.003)] * 3, collection), "hans")

    zones = {"up": up, "neck_base": neck_base, "waist": waist, "chest_half": rad["chestM"], "shoulders": (sh_l, sh_r)}
    return parts, socket, zones


def finish(parts, lod, collection, zones, driver):
    """Aplica Skin y Subdivision, une todo en una malla y reparte los materiales por zonas."""
    names = list(MATERIALS)
    objects = []
    for key, (ob, mat_name) in parts.items():
        levels = lod["subdivisions"] + (1 if key in ("torso", "head") else 0)
        if levels > 0:
            sub = ob.modifiers.new("sub", "SUBSURF")
            sub.levels = sub.render_levels = levels
        bpy.context.view_layer.objects.active = ob
        for mod in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        for name in names:
            ob.data.materials.append(material(name))
        idx = names.index(mat_name)
        for poly in ob.data.polygons:
            poly.material_index = idx
        objects.append((key, ob))
    z = driver["zones"]
    up, neck_base, waist = zones["up"], zones["neck_base"], zones["waist"]
    for key, ob in objects:
        mesh = ob.data
        for poly in mesh.polygons:
            c = poly.center
            if key == "torso":
                along = (c - neck_base).dot(up)
                if abs((c - waist).dot(up)) < z["accentBeltM"] / 2:
                    poly.material_index = names.index("suit_accent")
                elif along > -z["accentCollarM"]:
                    poly.material_index = names.index("suit_accent")
                elif abs(c.x) > zones["chest_half"] * z["secondarySideShare"]:
                    poly.material_index = names.index("suit_secondary")
        if key.startswith("arm"):
            verts = [v.co for v in mesh.vertices]
            # El puño (extremo del brazo más cercano al guante) en el color de acento.
            far = max(verts, key=lambda v: v.y)
            for poly in mesh.polygons:
                if (poly.center - far).length < z["accentCuffM"]:
                    poly.material_index = names.index("suit_accent")
    bpy.ops.object.select_all(action="DESELECT")
    for _, ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0][1]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = "driver_body"
    body.data.name = "driver_body"
    return body


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def main():
    args = script_args()
    shells_path, out_dir, report_path = args[0], args[1], args[2]
    thumbs = args[args.index("--thumbs") + 1] if "--thumbs" in args else None
    helmets = json.loads(open(args[args.index("--helmets") + 1], encoding="utf-8").read()) if "--helmets" in args else {}
    data = json.loads(open(shells_path, encoding="utf-8").read())
    driver = data["driver"]
    specs = {s["id"]: s for s in data["shells"]}
    report = []
    for era in driver["eras"]:
        shell = Shell(specs[era["shell"]], data["geometry"])
        entry = {"shell": era["shell"], "lods": {}}
        for lod in driver["lods"]:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            coll = bpy.context.scene.collection
            parts, socket, zones = build_body(driver, era, shell, lod, coll)
            body = finish(parts, lod, coll, zones, driver)
            if lod.get("decimate", 1.0) < 1.0:
                dec = body.modifiers.new("dec", "DECIMATE")
                dec.ratio = lod["decimate"]
                bpy.ops.object.modifier_apply(modifier="dec")
            tris = triangles(body)
            if tris > driver["maxTriangles"]:
                raise SystemExit(f"cuerpo {era['shell']} {lod['name']}: {tris} triángulos > {driver['maxTriangles']}")
            root = bpy.data.objects.new("driver", None)
            coll.objects.link(root)
            body.parent = root
            extra = []
            sock = bpy.data.objects.new("head_socket", None)
            coll.objects.link(sock)
            sock.parent = root
            sock.location = socket
            # Hombros como vacíos (driver-figure.json glbFrame.shoulderNodes) para colocar brazos propios si hace falta.
            for name, at in (("shoulder_l", zones["shoulders"][0]), ("shoulder_r", zones["shoulders"][1])):
                node = bpy.data.objects.new(name, None)
                coll.objects.link(node)
                node.parent = root
                node.location = at
                extra.append(node)
            root["overcutShell"] = era["shell"]
            path = os.path.join(out_dir, f"driver-{era['shell']}.{lod['name']}.glb")
            os.makedirs(out_dir, exist_ok=True)
            bpy.ops.object.select_all(action="DESELECT")
            for ob in (root, body, sock, *extra):
                ob.select_set(True)
            bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                                      export_apply=True, export_materials="EXPORT", export_extras=True)
            entry["lods"][lod["name"]] = {"file": os.path.basename(path), "triangles": tris}
            entry["headSocket"] = [round(c, 4) for c in gltf_from_blender(*socket)]
            entry["wheelCentre"] = [round(c, 4) for c in gltf_from_blender(*era["wheelCentre"])]
            log("piloto", era["shell"], lod["name"], tris)
            if thumbs and lod["name"] == "lod0":
                render_thumb(os.path.join(thumbs, f"driver-{era['shell']}.png"), socket, helmets.get(era["shell"]))
        report.append(entry)
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=1)


def render_thumb(path, socket, helmet=None):
    """Vista de revisión del cuerpo (tres cuartos por la izquierda) con un casco de la época en el head_socket."""
    scene = bpy.context.scene
    if helmet:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=helmet)
        for ob in set(bpy.data.objects) - before:
            if ob.parent is None:
                ob.location = socket
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.14, location=socket)
    for name, colour in (("suit_primary", (0.6, 0.02, 0.02, 1)), ("suit_secondary", (0.9, 0.9, 0.9, 1)), ("suit_accent", (0.02, 0.02, 0.02, 1)), ("gloves", (0.6, 0.02, 0.02, 1)), ("boots", (0.05, 0.05, 0.05, 1))):
        bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = colour
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.52, 0.56, 1)
    scene.world = world
    light = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    light.data.energy = 3
    light.rotation_euler = (0.7, 0.2, -0.8)
    scene.collection.objects.link(light)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = 50
    target = Vector((0, 0.15, 0.3))
    cam.location = target + Vector((-1.0, 0.55, 0.35)).normalized() * 2.6
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
