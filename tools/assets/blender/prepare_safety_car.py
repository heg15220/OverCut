"""Coche de seguridad de OverCut a partir del GLB de Sketchfab (RF-3D-02, RF-3D-04, RF-3D-05, RNF-03, SRS §7.3; ADR-001).

Uso:
  blender -b --python prepare_safety_car.py -- <original.glb> <carpaint de OverCut.png> <carpeta salida> [--lods 1,0.4,0.12]

Toma el "Mercedes SLS Safety Car" de Dave Love (CC BY 4.0) y lo deja listo para el juego:
  - fuera los cristales rotos (`DAMAGE_GLASS_*`) y el interior de alto detalle (`COCKPIT_HR`); se queda el de bajo
    detalle;
  - la textura base de `carpaint` pasa a ser la librea de OverCut (`safety_car_livery.py`) y la de `details` pierde sus
    insignias (la mitad izquierda de esa textura son la estrella y el emblema; la derecha, tornillos y rejillas);
  - un nodo por rueda (`wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr`, origen en el buje, rodar = girar su X local),
    como los coches (`normalize_car.py`);
  - la barra de luces: sus lentes en dos materiales emisivos `sc_light_l` y `sc_light_r` (mitad izquierda y derecha del
    coche) que la vista enciende por turnos (broadcast.json scLights);
  - el resto del coche en un solo nodo `body`;
  - convenio de salida de los coches: metros, Y arriba, morro a -Z (glTF), origen en el centro del eje trasero a ras de
    suelo. El modelo ya viene a escala real (4,67 m; el SLS mide 4,64 m): no se escala.

Resultado: <carpeta>/safety-car.lod0.glb … lod2.glb y safety-car.json (medidas y nodos para el manifiesto).
"""

import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, log, script_args, world_bbox, write_json  # noqa: E402

VERSION = 1
DROP_PREFIXES = ("DAMAGE_GLASS", "COCKPIT_HR")
DROP_MATERIALS = ("damage_glass",)   # the broken panes inside the doors' own meshes
HUBS = {"HUB_LF": "fl", "HUB_RF": "fr", "HUB_LR": "rl", "HUB_RR": "rr"}
LIGHT_PARTS = ("g_safety_sub1", "g_safety_sub2", "g_safety_light_side")
LIGHTBAR_PARTS = ("g_safety_sub0", "g_safety_sub4") + LIGHT_PARTS
DETAILS_BADGE_SHARE = 0.52
CONFIG = json.loads(open(os.path.join(os.path.dirname(__file__), "..", "assets.config.json"), encoding="utf-8").read())["safetyCar"]


def parse():
    args = script_args()
    options = {"lods": [1.0, 0.4, 0.12]}
    i = 3
    while i < len(args):
        if args[i] == "--lods":
            options["lods"] = [float(v) for v in args[i + 1].split(",")]; i += 2
        else:
            raise SystemExit(f"opción desconocida {args[i]}")
    return args[0], args[1], args[2], options


def root_of(ob):
    """The top part of the model this object belongs to (a child of RootNode), by name."""
    while ob.parent and not ob.parent.name.startswith("RootNode"):
        ob = ob.parent
    return ob.name


def select_only(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def join(objects, name):
    objects = [ob for ob in objects if ob.type == "MESH"]
    select_only(objects)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objects) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def material_named(name):
    for mat in bpy.data.materials:
        if mat.name.split(".")[0] == name:
            return mat
    raise SystemExit(f"no hay material {name}")


def base_image(mat):
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image is not None:
            for link in node.outputs["Color"].links:
                if link.to_socket.name == "Base Color":
                    return node
    raise SystemExit(f"{mat.name}: sin textura base")


def repaint(livery_path):
    node = base_image(material_named("carpaint"))
    img = bpy.data.images.load(livery_path)
    img.name = "carpaint_overcut"
    node.image = img
    # The badges of `details` (left part of its texture) go dark, the colour of the plain parts around them.
    details = base_image(material_named("details")).image
    w, h = details.size
    px = np.array(details.pixels[:], np.float32).reshape(h, w, 4)
    cut = int(w * DETAILS_BADGE_SHARE)
    px[:, :cut, :3] = np.median(px[:, cut:, :3].reshape(-1, 3), axis=0)
    details.pixels[:] = px.ravel()
    details.pack()


def plain_material(colour):
    """A flat painted material in one of the livery colours (safetyCar.livery.colors), shared by every badge."""
    name = f"sc_paint_{colour}"
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        r, g, b = (((v / 255.0 + 0.055) / 1.055) ** 2.4 for v in CONFIG["livery"]["colors"][colour])
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.5
        bsdf.inputs["Roughness"].default_value = 0.3
    return mat


def drop_material_faces(meshes):
    """Delete every face that wears one of DROP_MATERIALS (the doors carry their broken glass in the same mesh)."""
    dropped = 0
    for ob in meshes:
        names = [slot.material.name.split(".")[0] if slot.material else "" for slot in ob.material_slots]
        bad = {i for i, name in enumerate(names) if name in DROP_MATERIALS}
        if not bad:
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        faces = [f for f in bm.faces if f.material_index in bad]
        dropped += len(faces)
        bmesh.ops.delete(bm, geom=faces, context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
    log("caras de cristal roto quitadas:", dropped)


def strip_badges(meshes):
    """Delete every loose part whose centre falls in one of safetyCar.badges.boxes and wears one of its materials."""
    boxes = CONFIG["badges"]["boxes"]
    removed = {box["name"]: 0 for box in boxes}
    for ob in meshes:
        mw = ob.matrix_world
        names = [slot.material.name.split(".")[0] if slot.material else "" for slot in ob.material_slots]
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.faces.ensure_lookup_table()
        seen = set()
        doomed = []
        painted = {}
        for face in bm.faces:
            if face.index in seen:
                continue
            part, stack = [], [face]
            seen.add(face.index)
            while stack:
                f = stack.pop()
                part.append(f)
                for edge in f.edges:
                    for g in edge.link_faces:
                        if g.index not in seen:
                            seen.add(g.index)
                            stack.append(g)
            pts = [mw @ v.co for f in part for v in f.verts]
            centre = [(min(p[k] for p in pts) + max(p[k] for p in pts)) / 2 for k in range(3)]
            mats = {names[f.material_index] for f in part if f.material_index < len(names)}
            for box in boxes:
                if mats & set(box["materials"]) and all(abs(centre[k] - box["centre"][k]) <= box["half"][k] for k in range(3)):
                    if box.get("paint"):
                        painted.setdefault(box["paint"], []).extend(part)
                    else:
                        doomed += part
                    removed[box["name"]] += 1
                    break
        for colour, faces in painted.items():
            mat = plain_material(colour)
            if mat.name not in ob.data.materials:
                ob.data.materials.append(mat)
            index = list(ob.data.materials).index(mat)
            for f in faces:
                f.material_index = index
        if doomed:
            bmesh.ops.delete(bm, geom=list({f.index: f for f in doomed}.values()), context="FACES")
            bm.to_mesh(ob.data)
        bm.free()
    for name, count in removed.items():
        log("insignia", name, count, "piezas")
        if not count:
            raise SystemExit(f"insignia {name}: ninguna pieza en su caja (¿cambió el modelo?)")


def light_materials():
    out = {}
    for side in ("l", "r"):
        mat = bpy.data.materials.new(f"sc_light_{side}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (1.0, 0.42, 0.02, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.25
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.42, 0.02, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
        # Exported as the material's extras: without a difference gltf-transform's dedup merges the two halves.
        mat["lightSide"] = side
        out[side] = mat
    return out


def build(meshes):
    # 1. Out: broken glass and the detailed cockpit.
    drop = [ob for ob in bpy.context.scene.objects if root_of(ob).startswith(DROP_PREFIXES)]
    for ob in drop:
        bpy.data.objects.remove(ob, do_unlink=True)
    meshes = [ob for ob in bpy.context.scene.objects if ob.type == "MESH"]
    groups = {}
    for ob in meshes:
        groups.setdefault(root_of(ob).rsplit("_", 1)[0], []).append(ob)
    # 2. Wheels: one object per hub (rim, tyre, disc, calliper), named by where it is, not by its label.
    wheels = {}
    for prefix in HUBS:
        parts = groups.pop(prefix)
        wheels[prefix] = join(parts, prefix)
    lo, hi = world_bbox(list(wheels.values()))
    # 3. Light bar: lenses split by side into the two flashing materials, the housing to the body.
    lights = light_materials()
    lens = []
    for prefix in LIGHT_PARTS:
        lens += groups.pop(prefix, [])
    lens_ob = join(lens, "lightbar_lens")
    lens_ob.data.materials.clear()
    lens_ob.data.materials.append(lights["l"])
    lens_ob.data.materials.append(lights["r"])
    mw = lens_ob.matrix_world
    for poly in lens_ob.data.polygons:
        # Blender frame of the model: +X is the car's left (nose to -Y).
        poly.material_index = 0 if (mw @ poly.center).x > 0 else 1
    body_parts = [ob for parts in groups.values() for ob in parts]
    body = join(body_parts, "body")
    # 4. The cars' frame: nose to -Z in glTF = +Y in Blender (turn half a turn about Z), rear axle at the origin, ground at 0.
    turn = Matrix.Rotation(math.pi, 4, "Z")
    objects = [body, lens_ob] + list(wheels.values())
    for ob in objects:
        ob.matrix_world = turn @ ob.matrix_world
    select_only(objects)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    centres = {}
    for prefix, ob in wheels.items():
        a, b = world_bbox([ob])
        centres[prefix] = ((a + b) / 2, (b - a))
    # Rear axle: the two hubs furthest back (smallest Y, the nose now being +Y), whatever their labels say.
    rear = [c for c, _ in sorted(centres.values(), key=lambda item: item[0].y)[:2]]
    ground = world_bbox(objects)[0].z
    origin = Vector(((rear[0].x + rear[1].x) / 2, (rear[0].y + rear[1].y) / 2, ground))
    for ob in objects:
        ob.location -= origin
    select_only(objects)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    # 5. Wheel nodes named by position (front = +Y after the turn, left = -X after the turn), origin at the hub.
    named = {}
    for prefix, ob in wheels.items():
        a, b = world_bbox([ob])
        c = (a + b) / 2
        key = ("f" if c.y > 0.5 else "r") + ("l" if c.x < 0 else "r")
        ob.name = ob.data.name = f"wheel_{key}"
        bpy.context.scene.cursor.location = c
        select_only([ob])
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        named[key] = {"centre": [round(v, 4) for v in c], "radius": round((b.z - a.z) / 2, 4), "label": prefix}
    if sorted(named) != ["fl", "fr", "rl", "rr"]:
        raise SystemExit(f"ruedas mal identificadas: {named}")
    return body, lens_ob, [bpy.data.objects[f"wheel_{k}"] for k in ("fl", "fr", "rl", "rr")], named


def triangles(objects):
    total = 0
    for ob in objects:
        ob.data.calc_loop_triangles()
        total += len(ob.data.loop_triangles)
    return total


def decimate(objects, ratio):
    if ratio >= 0.999:
        return
    for ob in objects:
        mod = ob.modifiers.new("lod", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        select_only([ob])
        bpy.ops.object.modifier_apply(modifier=mod.name)


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_yup=True, export_apply=True,
        export_extras=True, export_image_format="AUTO", use_selection=False,
    )


def main():
    source, livery, out_dir, options = parse()
    os.makedirs(out_dir, exist_ok=True)
    meshes = import_glb(source)
    strip_badges(meshes)
    drop_material_faces(meshes)
    repaint(livery)
    body, lens, wheels, named = build(meshes)
    # Empties of the import (Sketchfab_model, RootNode…) out: only the five meshes stay.
    for ob in list(bpy.context.scene.objects):
        if ob.type != "MESH":
            bpy.data.objects.remove(ob, do_unlink=True)
    lo, hi = world_bbox([body, lens] + wheels)
    info = {
        "generator": f"prepare_safety_car.py v{VERSION}", "source": os.path.basename(source), "id": "safety-car",
        "lengthM": round(hi.y - lo.y, 3), "widthM": round(hi.x - lo.x, 3), "heightM": round(hi.z - lo.z, 3),
        "wheelbaseM": round(named["fl"]["centre"][1] - named["rl"]["centre"][1], 3),
        "wheels": named, "lights": ["sc_light_l", "sc_light_r"], "lods": [],
    }
    meshes_now = [body, lens] + wheels
    base = triangles(meshes_now)
    ratios = sorted(options["lods"], reverse=True)
    for level, ratio in enumerate(ratios):
        previous = ratios[level - 1] if level else 1.0
        # The light lenses are a few dozen triangles: never decimated (their two materials must survive).
        decimate([body] + wheels, ratio / previous)
        path = os.path.join(out_dir, f"safety-car.lod{level}.glb")
        export(path)
        info["lods"].append({"level": level, "ratio": ratio, "triangles": triangles(meshes_now), "file": os.path.basename(path)})
        log("LOD", level, info["lods"][-1]["triangles"], "triángulos de", base)
    write_json(os.path.join(out_dir, "safety-car.json"), info)
    log("coche de seguridad", info["lengthM"], "m, batalla", info["wheelbaseM"], "m")


main()
