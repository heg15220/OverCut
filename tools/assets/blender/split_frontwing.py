"""El alerón delantero de cada coche GLB como nodo propio `front_wing`, con sus placas laterales como hijos
`front_wing_ep_l` / `front_wing_ep_r` (INCIDENTS INC-5 §5; RF-DEV-08, RF-3D-02, RF-3D-05, RF-3D-06; RNF-02, RNF-03,
RNF-07; ADR-001).

Uso:
  blender -b --python-exit-code 1 --python split_frontwing.py -- <salida.json> @<fichero con el resto de argumentos, uno por línea>

  Argumentos por coche (el bloque empieza con el LOD0 de entrada: el de lod_source de build_assets.py, con neumáticos,
  alerones móviles y volante separados si lo están):
    <entrada.glb> --id <id> --lods <r0>,<r1>,<r2> --out <carpeta>
    --radius <m>          radio de la rueda delantera (manifiesto metrics.wheelRadiusM)
    [--licence <spdx>] [--allow-recolor 0|1]   una licencia ND o allowRecolor=false: fallback "licence-ND" sin tocar el GLB
    [--opts <json>]       umbrales (assets.config.json frontwing.split, con frontwing.review.<id> encima)
    [--digest <hex>]      huella de las entradas (build_assets.py la guarda para no repetir un coche ya separado)
  Globales: [--dry]   solo mide (estado, motivo, medidas) en <id>.fw.json, sin exportar GLB

Método (marco glTF del pipeline: metros, Y arriba, morro hacia -Z, origen en el eje trasero a nivel del suelo; los
nodos de rueda en sus bujes):

  1. Volumen del alerón: triángulos de la carrocería (no de las ruedas, del volante ni de los alerones móviles) con el
     centroide por delante del eje delantero más aheadOfTyreShare × radio de la rueda (por delante de casi todo el
     neumático) y por debajo de maxHeightM. Es el conjunto morro + alerón que se cambia en boxes (el morro bajo entra).
  2. Medida: envergadura (percentiles 1-99 de X), fondo (Z) y altura; aceptación con minSpanM..maxSpanM,
     minDepthM..maxDepthM y minTriangles..maxTriangles. Lo primero que falla da el motivo (span, depth, triangles).
  3. Placas laterales: los triángulos del volumen a menos de endplateM del extremo de la envergadura en cada lado (con
     al menos minEndplateTriangles); si un lado no llega, ese lado no tiene nodo (`endplates` lo dice).
  4. Separación (sin --dry): `front_wing` (vacío con origen en el centro del borde trasero del volumen, a la altura media:
     donde se une al morro; así un alerón ladeado gira sobre su anclaje) con la malla `front_wing_mesh` y, como hijos,
     `front_wing_ep_l` / `_r` (origen en el centro de cada placa) con su malla. Exporta <id>.lod0.fw.glb y, diezmando
     como normalize_car.py, lod1/lod2.

Determinista (RNF-05): mismas entradas, mismas caras, mismas cifras. Nunca en un GLB con licencia ND (SRS 3.3).
"""

import json
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args, write_json  # noqa: E402
import find_steering  # noqa: E402

VERSION = 1
DRY = False
WING = "front_wing"
PLATES = {-1: "front_wing_ep_l", 1: "front_wing_ep_r"}
# Defaults of assets.config.json frontwing.split (build_assets.py always passes them; only for a bare run).
DEFAULTS = {
    "aheadOfTyreShare": 0.55, "maxHeightM": 0.55, "minSpanM": 0.85, "maxSpanM": 2.3, "minDepthM": 0.12,
    "maxDepthM": 1.5, "minTriangles": 40, "maxTriangles": 80000, "endplateM": 0.09, "minEndplateTriangles": 6,
}
# glTF (Y up) -> Blender (Z up): (x, y, z) -> (x, -z, y).
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
ND = re.compile(r"(^|[-_ ])ND([-_ ]|$)", re.I)
SKIP = ("wheel_", "steering_wheel", "aero_flap_", "tyre_")


def parse():
    args = script_args()
    if len(args) == 2 and args[1].startswith("@"):
        with open(args[1][1:], encoding="utf-8") as handle:
            args = [args[0]] + [line.rstrip("\n") for line in handle if line.strip()]
    out, cars = args[0], []
    global DRY
    i = 1
    while i < len(args):
        a = args[i]
        if a == "--dry":
            DRY = True
            i += 1
        elif a.startswith("--"):
            key, value = a[2:], args[i + 1]
            car = cars[-1]
            if key in ("id", "out", "digest", "licence"):
                car[key] = value
            elif key == "radius":
                car["radius"] = float(value)
            elif key == "lods":
                car["lods"] = [float(v) for v in value.split(",")]
            elif key == "allow-recolor":
                car["allow_recolor"] = value == "1"
            elif key == "opts":
                car["opts"] = {**DEFAULTS, **json.loads(value)}
            else:
                raise SystemExit(f"argumento desconocido {a}")
            i += 2
        else:
            cars.append({"path": a, "opts": dict(DEFAULTS), "allow_recolor": True, "radius": 0.33})
            i += 1
    return out, cars


def licence_nd(car):
    """A licence that forbids derivatives (CC BY-ND, any ND) or allowRecolor=false (SRS 3.3, RF-3D-06)."""
    return bool(ND.search(car.get("licence") or "")) or not car.get("allow_recolor", True)


def under_wheels():
    names = set()
    for ob in bpy.context.scene.objects:
        if ob.name.startswith(("wheel_", "aero_flap_", "steering_wheel")):
            names.add(ob.name)
            names.update(o.name for o in ob.children_recursive)
    return names


def front_hub_z():
    """The front axle's z in the glTF frame: the mean of the wheel_fl / wheel_fr empties (Blender y -> glTF -z)."""
    zs = []
    for name in ("wheel_fl", "wheel_fr"):
        ob = bpy.data.objects.get(name)
        if ob is not None:
            zs.append(-ob.matrix_world.translation.y)
    return float(np.mean(zs)) if zs else None


def measure(c, hub_z, radius, opts):
    """The wing's triangles and measures (module docstring, steps 1-3)."""
    centre = c.mean(axis=1)
    limit = hub_z - opts["aheadOfTyreShare"] * radius
    inside = (centre[:, 2] < limit) & (centre[:, 1] < opts["maxHeightM"])
    idx = np.nonzero(inside)[0]
    m = {"tris": idx, "aheadZ": round(float(limit), 3)}
    if len(idx) < opts["minTriangles"] or len(idx) > opts["maxTriangles"]:
        m.update({"status": "fallback", "reason": "triangles", "detail": f"{len(idx)} triángulos en el volumen"})
        return m
    pts = c[idx].reshape(-1, 3)
    lo_x, hi_x = np.percentile(pts[:, 0], [1, 99])
    span = float(hi_x - lo_x)
    depth = float(pts[:, 2].max() - pts[:, 2].min())
    m.update({"spanM": round(span, 3), "depthM": round(depth, 3), "topM": round(float(pts[:, 1].max()), 3),
              "leadM": round(float(pts[:, 2].min()), 3), "trailM": round(float(pts[:, 2].max()), 3)})
    if not opts["minSpanM"] <= span <= opts["maxSpanM"]:
        m.update({"status": "fallback", "reason": "span", "detail": f"envergadura {span:.2f} m"})
        return m
    if not opts["minDepthM"] <= depth <= opts["maxDepthM"]:
        m.update({"status": "fallback", "reason": "depth", "detail": f"fondo {depth:.2f} m"})
        return m
    pivot = [0.0, round(float(np.median(pts[:, 1])), 3), round(float(pts[:, 2].max()), 3)]
    plates = {}
    for side in (-1, 1):
        edge = hi_x if side > 0 else lo_x
        near = idx[np.abs(centre[idx, 0] - edge) < opts["endplateM"]]
        near = near[np.sign(centre[near, 0]) == side]
        if len(near) >= opts["minEndplateTriangles"]:
            pp = c[near].reshape(-1, 3)
            plates[side] = {"tris": near, "pivot": [round(float(v), 3) for v in pp.mean(axis=0)]}
    m.update({"status": "split", "pivotM": pivot, "plates": plates})
    return m


# ------------------------------------------------------------------ separation (split_flaps.py, by face attribute)

def mark(owners, tri_values):
    offset = 0
    for ob, poly in owners:
        n = len(poly)
        vals = tri_values[offset:offset + n]
        offset += n
        face = np.zeros(len(ob.data.polygons), dtype=np.int32)
        nz = vals != 0
        face[poly[nz]] = vals[nz]
        attr = ob.data.attributes.get("fwid") or ob.data.attributes.new("fwid", "INT", "FACE")
        attr.data.foreach_set("value", face)


def select_faces(ob, value):
    attr = ob.data.attributes.get("fwid")
    if attr is None:
        return False
    vals = np.zeros(len(ob.data.polygons), dtype=np.int32)
    attr.data.foreach_get("value", vals)
    sel = vals == value
    if not sel.any():
        return False
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    ob.data.polygons.foreach_set("select", sel)
    ob.data.vertices.foreach_set("select", np.zeros(len(ob.data.vertices), dtype=bool))
    ob.data.edges.foreach_set("select", np.zeros(len(ob.data.edges), dtype=bool))
    ob.data.update()
    return True


def separate(objects, value, pivot_gl, name, parent=None):
    """The faces marked `value` into one mesh `<name>_mesh`, child at identity of an empty `name` at `pivot_gl`."""
    parts = []
    for ob in objects:
        if not select_faces(ob, value):
            continue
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
    mesh = bpy.context.view_layer.objects.active
    world = mesh.matrix_world.copy()
    mesh.parent = None
    target = C @ Matrix.Translation(Vector(pivot_gl)) @ C.inverted()
    mesh.data.transform(target.inverted() @ world)
    node = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(node)
    node.matrix_world = target
    if parent is not None:
        node.parent = parent
        node.matrix_parent_inverse = parent.matrix_world.inverted()
    mesh.parent = node
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mesh.matrix_basis = Matrix.Identity(4)
    mesh.name = name + "_mesh"
    mesh.data.name = name + "_mesh"
    if mesh.data.attributes.get("fwid"):
        mesh.data.attributes.remove(mesh.data.attributes["fwid"])
    return node, mesh


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons)]


def tri_count(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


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


def public_part(m):
    out = {k: v for k, v in m.items() if k not in ("tris", "plates")}
    out["endplates"] = sorted("l" if s < 0 else "r" for s in (m.get("plates") or {}))
    return out


def split_car(car):
    row = {"generator": f"split_frontwing.py v{VERSION}", "input": os.path.basename(car["path"]), "modified": False}
    if car["opts"].get("reject"):
        row.update({"status": "fallback", "reason": "review", "detail": car["opts"]["reject"]})
        return row
    if licence_nd(car):
        row.update({"status": "fallback", "reason": "licence-ND", "detail": f"licencia {car.get('licence')} / allowRecolor={car.get('allow_recolor')}: el GLB no se toca"})
        return row
    meshes = find_steering.import_glb(car["path"])
    skip = under_wheels()
    body = [m for m in meshes if m.name not in skip and not m.name.startswith(SKIP)]
    hub_z = front_hub_z()
    if hub_z is None:
        row.update({"status": "fallback", "reason": "wheels", "detail": "sin nodos wheel_fl/wheel_fr"})
        return row
    owners = []
    c, _ = find_steering.triangles(body, owners)
    m = measure(c, hub_z, car["radius"], car["opts"])
    row["wing"] = public_part(m)
    if m["status"] != "split":
        row.update({"status": "fallback", "reason": m["reason"], "detail": m.get("detail")})
        return row
    row.update({"status": "split", "modified": True})
    if DRY:
        return row
    values = np.zeros(len(c), dtype=np.int32)
    values[m["tris"]] = 1
    for side, plate in m["plates"].items():
        values[plate["tris"]] = 2 if side < 0 else 3
    objects = [ob for ob, _ in owners]
    mark(owners, values)
    wing = separate(objects, 1, m["pivotM"], WING)
    if wing is None:
        row.update({"status": "fallback", "reason": "triangles", "detail": "separación vacía en Blender", "modified": False})
        return row
    plates = {}
    for side, plate in m["plates"].items():
        made = separate(objects, 2 if side < 0 else 3, plate["pivot"], PLATES[side], parent=wing[0])
        if made is not None:
            plates[PLATES[side]] = made
    for ob in objects:
        if ob.name in bpy.data.objects and ob.data.attributes.get("fwid"):
            ob.data.attributes.remove(ob.data.attributes["fwid"])
    # A body mesh left with no faces would export as an empty node.
    for ob in objects:
        if ob.name in bpy.data.objects and not len(ob.data.polygons):
            bpy.data.objects.remove(ob, do_unlink=True)
    row["nodes"] = {"wing": WING, "endplates": sorted(plates)}
    row["triangles"] = []
    lods = sorted(car["lods"], reverse=True)
    for level, ratio in enumerate(lods):
        previous = lods[level - 1] if level else lods[0]
        decimate(mesh_objects(), ratio / previous)
        path = os.path.join(car["out"], f"{car['id']}.lod{level}.fw.glb")
        export(path)
        row["triangles"].append({"level": level, "total": sum(tri_count(o) for o in mesh_objects()),
                                 "wing": tri_count(wing[1]) + sum(tri_count(p[1]) for p in plates.values()),
                                 "file": os.path.basename(path)})
    return row


def main():
    out, cars = parse()
    results = {}
    for car in cars:
        try:
            row = split_car(car)
        except Exception as error:  # noqa: BLE001
            row = {"generator": f"split_frontwing.py v{VERSION}", "status": "fallback", "reason": "error", "detail": str(error), "modified": False}
        row["opts"] = {k: v for k, v in car["opts"].items() if not k.startswith("_")}
        row["digest"] = car.get("digest")
        row["dry"] = DRY
        results[car["id"]] = row
        wing = row.get("wing", {})
        log(car["id"], row["status"], row.get("reason", ""), wing.get("spanM"), wing.get("depthM"), row.get("detail", ""))
        write_json(os.path.join(car["out"], f"{car['id']}.fw.json"), row)
    write_json(out, results)


if __name__ == "__main__":
    main()
