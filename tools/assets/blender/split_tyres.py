"""Los neumáticos de cada coche GLB como mallas propias, sin la marca que trae el modelo (RF-SIM-03, RF-3D-02,
RF-3D-05, RF-3D-06; RNF-02, RNF-03, RNF-07; ADR-001).

Uso:
  blender -b --python-exit-code 1 --python split_tyres.py -- <salida.json> @<fichero con el resto de argumentos, uno por línea>

  Argumentos por coche (el bloque empieza con el LOD0 de entrada: el de lod_source de build_assets.py, con los alerones
  y el volante separados si lo están):
    <entrada.glb> --id <id> --lods <r0>,<r1>,<r2> --out <carpeta>
    --radius wheel_fl=<m>,wheel_fr=<m>,...   radio del neumático medido por normalize_car.py (manifiesto metrics)
    --rim-share <0..1>   llanta / radio de la época, solo si la medida no sale (neumático soldado a la llanta)
    [--licence <spdx>] [--allow-recolor 0|1]   una licencia ND o allowRecolor=false: fallback "licence-ND" sin tocar el GLB
    [--opts <json>]      umbrales (assets.config.json tyres.split, con tyres.review.<id> encima)
    [--digest <hex>]     huella de las entradas (build_assets.py la guarda para no repetir un coche ya separado)
  Globales: [--renders <carpeta>] [--dry]
    --dry       solo mide (estado, motivo, perfil) en <id>.tyres.json y la salida, sin exportar GLB ni renders
    --renders   por coche <id>.tyres.png: rueda delantera izquierda de lado con el resultado (neumático liso), la misma
                con el neumático separado en rojo y corte cenital por el buje de la trasera izquierda con el perfil medido
                del flanco (puntos verdes) para la revisión humana

Por qué geométrico: muchos modelos comparten material o atlas entre neumático, llanta y suspensión (los de 2023 llevan
un solo material para todo el coche), así que el nombre del material no sirve. En el marco de cada nodo de rueda
(normalize_car.py: origen en el buje, eje en X):

  1. Banda de rodadura: caras a radio en [treadMinShare, 1.02] del radio R del neumático (el que midió
     normalize_car.py) con la normal radial (|n·r| >= treadRadialNormalMin, de cualquier orientación: hay modelos con
     las normales al revés). Sus percentiles 2-98 en X dan el ancho [xa, xb] y el centro; fallback "tread" sin banda o
     "width" con un ancho fuera de [minWidthM, maxWidthM].
  2. Piezas sueltas de la rueda (conectividad por vértice) y volumen del neumático: radio en [0,85 × llanta de la época,
     1.03 R] y X en [xa - axialMarginM, xb + axialMarginM]. Candidatas: las caras dentro del volumen de las piezas con
     banda (la llanta soldada en un atlas se queda fuera) y las piezas enteras dentro del volumen con forma de anillo
     (caras en al menos ringSectors de 36 sectores: flancos sueltos).
  3. Llanta rimR: bajando desde la banda, donde la cara exterior de las candidatas cae rimDropM bajo su abombado (la
     cara o el tapacubos hundidos) o se acaba (pieza solo de goma: su talón); a pasos de rimScanStepM y por cada cara.
     Fuera de [minRimShare, maxRimShare] vale la de la época (--rim-share, nota en el JSON). Neumático = candidatas por
     encima de rimR, más las piezas locales enteras dentro del volumen a decalGapM de las caras del flanco (letras en
     relieve, calcas, una pegatina que pasa por el talón).
  4. Perfil del flanco por cara (minus = -X, plus = +X del nodo): en profileSamples radios de rimR a R, el desplazamiento
     axial máximo desde el centro de los vértices del neumático en esa banda de radio (huecos interpolados; una cara sin
     vértices copia la otra). Es lo que la vista recorre con la marca (three/tyreSidewall.js).
  5. Aceptación: flanco en al menos minCoverage de los 36 sectores angulares en la cara mejor cubierta; caras de
     neumático en [minFaces, maxFaces]. Lo primero que falla da el motivo (tread, width, coverage, faces).
  6. Separación (sin --dry): las caras del neumático de cada rueda, y las de la carrocería que quedan enteras dentro del
     volumen que barre la rueda (bodyGapM; normalize_car.py dejó ahí la banda del Renault de 2005, que no giraba), van a
     su malla `tyre_fl|fr|rl|rr`, hija del nodo de la rueda (gira y gira la dirección con ella), con un solo material
     `tyre_rubber` sin textura ni UV (color rubber de tyre-markings.json): ninguna marca dibujada del modelo sobrevive.
     Exporta <id>.lod0.tyres.glb y, diezmando como normalize_car.py, lod1/lod2.

Determinista (RNF-05): mismas entradas, mismas caras, mismas cifras.
"""

import json
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args, write_json  # noqa: E402
import find_steering  # noqa: E402

VERSION = 1
DRY = False
WHEELS = ("wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr")
# Defaults of assets.config.json tyres.split (build_assets.py always passes them; only for a bare run).
DEFAULTS = {
    "treadMinShare": 0.9, "treadAxialNormalMax": 0.85, "treadRadialNormalMin": 0.5, "minWidthM": 0.12, "maxWidthM": 0.8,
    "axialMarginM": 0.07, "ringSectors": 22, "rimScanStepM": 0.004, "rimDropM": 0.02, "decalGapM": 0.006, "bodyGapM": 0.01,
    "wholePieceShare": 0.95, "minRimShare": 0.4, "maxRimShare": 0.82,
    "profileSamples": 12, "minCoverage": 0.9, "minFaces": 24, "maxFaces": 120000, "rubber": "#141416", "roughness": 0.88,
}
ND = re.compile(r"(^|[-_ ])ND([-_ ]|$)", re.I)


def parse():
    args = script_args()
    if len(args) == 2 and args[1].startswith("@"):
        with open(args[1][1:], encoding="utf-8") as handle:
            args = [args[0]] + [line.rstrip("\n") for line in handle if line.strip()]
    out, cars, renders = args[0], [], None
    global DRY
    i = 1
    while i < len(args):
        a = args[i]
        if a == "--dry":
            DRY = True
            i += 1
        elif a == "--renders":
            renders = os.path.abspath(args[i + 1])
            i += 2
        elif a.startswith("--"):
            key, value = a[2:], args[i + 1]
            car = cars[-1]
            if key in ("id", "out", "digest", "licence"):
                car[key] = value
            elif key == "rim-share":
                car["rim_share"] = float(value)
            elif key == "lods":
                car["lods"] = [float(v) for v in value.split(",")]
            elif key == "radius":
                car["radius"] = {k: float(v) for k, v in (p.split("=") for p in value.split(",") if "=" in p)}
            elif key == "allow-recolor":
                car["allow_recolor"] = value == "1"
            elif key == "opts":
                car["opts"] = {**DEFAULTS, **json.loads(value)}
            else:
                raise SystemExit(f"argumento desconocido {a}")
            i += 2
        else:
            cars.append({"path": a, "opts": dict(DEFAULTS), "allow_recolor": True, "radius": {}, "rim_share": 0.6})
            i += 1
    return out, cars, renders


def licence_nd(car):
    """A licence that forbids derivatives (CC BY-ND, any ND) or allowRecolor=false (SRS 3.3, ADR-001)."""
    return bool(ND.search(car.get("licence") or "")) or not car.get("allow_recolor", True)


# ------------------------------------------------------------------ geometry (wheel node frame: Blender axes, axle X)

def wheel_polygons(empty, objects=None):
    """Every polygon of the meshes under a wheel node (or of `objects`), in the node's frame: a list of per-mesh dicts
    with the object, polygon centres, normals, areas, vertex coordinates and the polygons' vertex index lists."""
    inv = empty.matrix_world.inverted()
    out = []
    if objects is None:
        objects = [o for o in empty.children_recursive if o.type == "MESH" and len(o.data.polygons)]
    for ob in objects:
        me = ob.data
        m = np.array(inv @ ob.matrix_world, dtype=np.float64)
        n = len(me.polygons)
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
        cen = np.empty(n * 3)
        me.polygons.foreach_get("center", cen)
        cen = cen.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
        nor = np.empty(n * 3)
        me.polygons.foreach_get("normal", nor)
        nor = nor.reshape(-1, 3) @ m[:3, :3].T
        nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-12)
        area = np.empty(n)
        me.polygons.foreach_get("area", area)
        area *= abs(np.linalg.det(m[:3, :3])) ** (2 / 3)
        loop_total = np.empty(n, dtype=np.int64)
        me.polygons.foreach_get("loop_total", loop_total)
        verts = np.empty(len(me.loops), dtype=np.int64)
        me.loops.foreach_get("vertex_index", verts)
        out.append({"ob": ob, "co": co, "cen": cen, "nor": nor, "area": area, "loop_total": loop_total, "verts": verts})
    return out


def islands(part):
    """Loose pieces by shared vertex index: an island label per polygon."""
    n_v = len(part["co"])
    parent = np.arange(n_v)

    def find(a):
        root = a
        while parent[root] != root:
            root = parent[root]
        while parent[a] != root:
            parent[a], a = root, parent[a]
        return root

    starts = np.concatenate([[0], np.cumsum(part["loop_total"])[:-1]])
    for s, t in zip(starts, part["loop_total"]):
        loop = part["verts"][s:s + t]
        ra = find(loop[0])
        for v in loop[1:]:
            rb = find(v)
            if rb != ra:
                parent[rb] = ra
    roots = np.array([find(v) for v in range(n_v)])
    return roots[part["verts"][starts]], starts


def poly_vertices(parts, mask):
    """Vertex coordinates of the polygons `mask` (over all parts), each vertex once per part."""
    pts = []
    k0 = 0
    for p in parts:
        n = len(p["cen"])
        m = mask[k0:k0 + n]
        k0 += n
        if m.any():
            pts.append(p["co"][np.unique(p["verts"][np.repeat(m, p["loop_total"])])])
    return np.concatenate(pts) if pts else np.zeros((0, 3))


def outer_profile(pts, xc, side, radii, half):
    """Max axial offset (side * (x - xc)) of the points in each radius band, gaps interpolated; None without points."""
    pr = np.hypot(pts[:, 1], pts[:, 2])
    vals = []
    for rk in radii:
        sel = (np.abs(pr - rk) <= half) & ((pts[:, 0] - xc) * side > 0)
        vals.append(float(((pts[sel, 0] - xc) * side).max()) if sel.any() else None)
    known = [i for i, v in enumerate(vals) if v is not None]
    if not known:
        return None
    return list(np.interp(np.arange(len(radii)), known, [vals[i] for i in known]))


def measure_wheel(parts, radius, rim_share, opts):
    """Steps 1-5 of the module docstring for one wheel: (row, masks) with masks a list of bool arrays (one per part,
    True = tyre polygon); row has status split|fallback."""
    if not parts:
        return {"status": "fallback", "reason": "faces", "detail": "rueda sin mallas"}, []
    cen = np.concatenate([p["cen"] for p in parts])
    nor = np.concatenate([p["nor"] for p in parts])
    area = np.concatenate([p["area"] for p in parts])
    r = np.hypot(cen[:, 1], cen[:, 2])
    radial = np.stack([np.zeros_like(r), cen[:, 1], cen[:, 2]], axis=1) / np.maximum(r[:, None], 1e-9)
    R = radius or float(np.percentile(r, 99.5))
    # 1. The tread (normals of either orientation: some models have them flipped).
    tread = (r >= opts["treadMinShare"] * R) & (r <= 1.02 * R) & (np.abs(nor[:, 0]) <= opts["treadAxialNormalMax"]) \
        & (np.abs((nor * radial).sum(axis=1)) >= opts["treadRadialNormalMin"])
    if area[tread].sum() < 1e-4:
        return {"status": "fallback", "reason": "tread", "detail": f"sin banda de rodadura a radio {R:.3f} m"}, []
    order = np.argsort(cen[tread, 0])
    cum = np.cumsum(area[tread][order])
    xs = cen[tread, 0][order]
    xa = float(xs[np.searchsorted(cum, cum[-1] * 0.02)])
    xb = float(xs[min(len(xs) - 1, np.searchsorted(cum, cum[-1] * 0.98))])
    width = xb - xa
    if not (opts["minWidthM"] <= width <= opts["maxWidthM"]):
        return {"status": "fallback", "reason": "width", "detail": f"ancho de banda {width:.3f} m fuera de [{opts['minWidthM']}, {opts['maxWidthM']}]"}, []
    xc = (xa + xb) / 2
    # 2. Loose pieces (labels unique across parts) and the volume of the tyre, from a little under the era's rim.
    labels = [islands(p)[0] + 10_000_000 * k for k, p in enumerate(parts)]
    lab_all = np.concatenate(labels)
    tyre_island = np.isin(lab_all, np.unique(lab_all[tread]))
    prior = rim_share * R
    lo_r = prior * 0.85
    margin = opts["axialMarginM"]
    in_x = (cen[:, 0] >= xa - margin) & (cen[:, 0] <= xb + margin)
    wide = (r >= lo_r) & (r <= 1.03 * R) & in_x
    uniq, inverse = np.unique(lab_all, return_inverse=True)
    total = np.bincount(inverse, weights=area, minlength=len(uniq))
    within = np.bincount(inverse, weights=area * wide, minlength=len(uniq))
    whole = ((within >= opts["wholePieceShare"] * np.maximum(total, 1e-12)) & (total > 0))[inverse]
    ang = np.floor((np.arctan2(cen[:, 2], cen[:, 1]) + math.pi) / (2 * math.pi) * 36).astype(int) % 36
    sectors = np.zeros((len(uniq), 36), dtype=bool)
    sectors[inverse, ang] = True
    ring = (sectors.sum(axis=1) >= opts["ringSectors"])[inverse]
    cand = (tyre_island & wide) | (whole & ring)
    # 3. The rim: going in from the tread, where the outer face of the candidates drops dropM under its bulge (the
    # wheel's face or cover is recessed) or ends (a rubber-only piece: its bead).
    pts = poly_vertices(parts, cand)
    step = opts["rimScanStepM"]
    radii_fine = np.arange(R, lo_r, -step)
    rims = []
    for side in (-1, 1):
        prof = outer_profile(pts, xc, side, radii_fine, step * 0.75)
        if prof is None:
            continue
        pr = np.hypot(pts[:, 1], pts[:, 2])
        lowest = float(pr[(pts[:, 0] - xc) * side > 0].min())
        peak = max(prof)
        edge = max(lowest, lo_r)
        for rk, v in zip(radii_fine, prof):
            if rk < lowest:
                break
            if v < peak - opts["rimDropM"]:
                edge = rk + step / 2
                break
            edge = rk
        rims.append(edge)
    rim_r = max(rims) if rims else prior
    rim_note = "measured"
    if not (opts["minRimShare"] <= rim_r / R <= opts["maxRimShare"]):
        rim_note = f"era (medido {rim_r / R:.2f} fuera de rango)"
        rim_r = prior
    tyre = cand & (r >= rim_r - 0.002)
    # Local pieces on the sidewall (relief letters, decals, a compound sticker that runs over the bead): whole inside
    # the volume (from a little under the rim) and within decalGapM of the sidewall's faces.
    xs_lo, xs_hi = xa, xb
    if tyre.any():
        tp = poly_vertices(parts, tyre)
        xs_lo, xs_hi = float(np.percentile(tp[:, 0], 0.5)), float(np.percentile(tp[:, 0], 99.5))
        gap = opts["decalGapM"]
        local = ~ring & (r >= lo_r) & (r <= 1.03 * R) & (cen[:, 0] >= xs_lo - gap) & (cen[:, 0] <= xs_hi + gap)
        within_l = np.bincount(inverse, weights=area * local, minlength=len(uniq))
        tyre |= ((within_l >= opts["wholePieceShare"] * np.maximum(total, 1e-12)) & (total > 0))[inverse] & local
    faces = int(tyre.sum())
    # 4. The profile from the tyre polygons' vertices.
    pts = poly_vertices(parts, tyre)
    samples = int(opts["profileSamples"])
    radii = np.linspace(rim_r, R, samples)
    half = (R - rim_r) / (samples - 1) * 0.75
    prof = {key: outer_profile(pts, xc, side, radii, half) for side, key in ((-1, "minus"), (1, "plus"))}
    if prof["minus"] is None and prof["plus"] is None:
        return {"status": "fallback", "reason": "coverage", "detail": "sin vértices de flanco"}, []
    mirrored = [key for key in ("minus", "plus") if prof[key] is None]
    for key in mirrored:
        prof[key] = prof["plus" if key == "minus" else "minus"]
    # 5. Coverage: angular sectors with sidewall (faces' centres and corners) on each face.
    side_wall = tyre & (np.abs(nor[:, 0]) >= 0.35) & (r < 0.97 * R)
    coverage = {}
    for side, key in ((-1, "minus"), (1, "plus")):
        sel = side_wall & ((cen[:, 0] - xc) * side > 0)
        corners = poly_vertices(parts, sel)
        a = np.concatenate([np.arctan2(cen[sel, 2], cen[sel, 1]), np.arctan2(corners[:, 2], corners[:, 1])])
        coverage[key] = round(len(np.unique(np.floor((a + math.pi) / (2 * math.pi) * 36).astype(int) % 36)) / 36, 3)
    row = {
        "radiusM": round(R, 4), "rimM": round(rim_r, 4), "rimSource": rim_note, "treadM": [round(xa, 4), round(xb, 4)],
        "centreM": [round(xc, 4), 0.0, 0.0], "extentX": [round(xs_lo, 4), round(xs_hi, 4)], "faces": faces, "coverage": coverage,
        "profile": [[round(float(rk), 4), round(float(prof["minus"][i]), 4), round(float(prof["plus"][i]), 4)] for i, rk in enumerate(radii)],
    }
    if mirrored:
        row["mirrored"] = mirrored
    if not (opts["minFaces"] <= faces <= opts["maxFaces"]):
        return {**row, "status": "fallback", "reason": "faces", "detail": f"{faces} caras de neumático fuera de [{opts['minFaces']}, {opts['maxFaces']}]"}, []
    outer = max(coverage.values())
    if outer < opts["minCoverage"]:
        return {**row, "status": "fallback", "reason": "coverage", "detail": f"flanco en {outer:.0%} de los sectores (< {opts['minCoverage']:.0%})"}, []
    masks = []
    k0 = 0
    for p in parts:
        n = len(p["cen"])
        masks.append(tyre[k0:k0 + n].copy())
        k0 += n
    return {**row, "status": "split"}, masks


def body_tyre_masks(body, row, opts):
    """Tyre polygons normalize_car.py left in the car's body (the 2005 Renault's tread did not spin with its wheel):
    polygons of the body meshes `body` (wheel_polygons of the body in this wheel's frame) whose every corner lies inside
    the tyre's swept volume - radius in [rimM, 1.03 radiusM], X within bodyGapM of the sidewalls' faces - where nothing
    but the tyre can be (anything there would hit the tyre as it turns)."""
    lo_x, hi_x = row["extentX"][0] - opts["bodyGapM"], row["extentX"][1] + opts["bodyGapM"]
    rim, R = row["rimM"] - 0.003, row["radiusM"] * 1.03
    masks = []
    for p in body:
        co = p["co"]
        ok = (co[:, 0] >= lo_x) & (co[:, 0] <= hi_x)
        rr = np.hypot(co[:, 1], co[:, 2])
        ok &= (rr >= rim) & (rr <= R)
        starts = np.concatenate([[0], np.cumsum(p["loop_total"])[:-1]])
        masks.append(np.minimum.reduceat(ok[p["verts"]].astype(np.int8), starts).astype(bool) if len(starts) else np.zeros(0, bool))
    return masks


# ------------------------------------------------------------------ separation

def rubber_material(opts):
    mat = bpy.data.materials.get("tyre_rubber")
    if mat:
        return mat
    mat = bpy.data.materials.new("tyre_rubber")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    hexa = opts["rubber"].lstrip("#")
    srgb = [int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
    bsdf.inputs["Roughness"].default_value = opts["roughness"]
    bsdf.inputs["Metallic"].default_value = 0.0
    mat.diffuse_color = (*lin, 1.0)
    return mat


def separate_tyre(empty, parts, masks, name, material):
    """The tyre polygons of every mesh under the wheel node into one mesh `name`, child of the node at identity."""
    made = []
    for p, mask in zip(parts, masks):
        if not mask.any():
            continue
        ob = p["ob"]
        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        ob.data.polygons.foreach_set("select", mask)
        ob.data.vertices.foreach_set("select", np.zeros(len(ob.data.vertices), dtype=bool))
        ob.data.edges.foreach_set("select", np.zeros(len(ob.data.edges), dtype=bool))
        ob.data.update()
        before = set(bpy.context.scene.objects)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
        bpy.ops.mesh.separate(type="SELECTED")
        bpy.ops.object.mode_set(mode="OBJECT")
        made += [o for o in bpy.context.scene.objects if o not in before]
    if not made:
        return None
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in made:
        o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    if len(made) > 1:
        bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    world = mesh.matrix_world.copy()
    mesh.parent = None
    mesh.data.transform(empty.matrix_world.inverted() @ world)
    mesh.parent = empty
    mesh.matrix_parent_inverse.identity()
    mesh.matrix_basis.identity()
    mesh.name = name
    mesh.data.name = name
    mesh.data.materials.clear()
    mesh.data.materials.append(material)
    mesh.data.polygons.foreach_set("material_index", np.zeros(len(mesh.data.polygons), dtype=np.int32))
    # No texture coordinates are needed on plain rubber (and none of the model's drawn marking can come back).
    for uv in list(mesh.data.uv_layers):
        mesh.data.uv_layers.remove(uv)
    mesh.data.update()
    # A wheel mesh left with no faces would export as an empty node.
    for p in parts:
        if p["ob"].name in bpy.data.objects and not len(p["ob"].data.polygons):
            bpy.data.objects.remove(p["ob"], do_unlink=True)
    return mesh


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


# ------------------------------------------------------------------ renders

def render_strip(car, row, tyres, renders):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 420, 420
    shots = []
    fl = bpy.data.objects["wheel_fl"]
    rl = bpy.data.objects["wheel_rl"]
    hub_fl = fl.matrix_world.translation
    hub_rl = rl.matrix_world.translation
    gl = lambda v: [v.x, v.z, -v.y]  # noqa: E731
    R = row["wheels"]["wheel_fl"]["radiusM"]

    def shoot(eye, target, colour, ortho=None, clip=None, clip_end=50):
        scene.display.shading.color_type = colour
        find_steering.look_camera(eye, target, 30, ortho=ortho, clip=clip, clip_end=clip_end)
        path = os.path.join(renders, f"{car['id']}.tyres.{len(shots)}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        shots.append(path)

    meshes = mesh_objects()
    for ob in meshes:
        ob.color = (0.9, 0.12, 0.1, 1.0) if ob in tyres else (0.62, 0.62, 0.62, 1.0)
    centre = gl(hub_fl)
    # Left side (the car's left is -X): the wheel seen from outside, with its textures, then classified.
    eye = [centre[0] - 2.2, centre[1] + 0.25, centre[2] + 0.6]
    shoot(eye, centre, "TEXTURE", ortho=R * 3.2)
    shoot(eye, centre, "OBJECT", ortho=R * 3.2)
    # Section from above through the rear-left hub, the profile's points in green.
    rc = gl(hub_rl)
    w = row["wheels"]["wheel_rl"]
    marks = []
    for rk, minus, plus in w["profile"]:
        for side, out in ((-1, minus), (1, plus)):
            x = rc[0] + w["centreM"][0] + side * out
            marks.append(find_steering.marker("prof", [x, rc[1], rc[2] + rk], (0.1, 0.85, 0.2), radius=0.006))
            marks.append(find_steering.marker("prof", [x, rc[1], rc[2] - rk], (0.1, 0.85, 0.2), radius=0.006))
    for m in marks:
        m.color = (0.1, 0.85, 0.2, 1.0)
    shoot([rc[0], rc[1] + 3.0, rc[2]], [rc[0], rc[1], rc[2] + 0.001], "OBJECT", ortho=w["radiusM"] * 2.6, clip=3.0)
    for m in marks:
        bpy.data.objects.remove(m, do_unlink=True)
    images = [bpy.data.images.load(p) for p in shots]
    wpx, hpx = images[0].size
    strip = np.zeros((hpx, wpx * len(images), 4), dtype=np.float32)
    for k, img in enumerate(images):
        px = np.empty(wpx * hpx * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        strip[:, k * wpx:(k + 1) * wpx] = px.reshape(hpx, wpx, 4)
    out = bpy.data.images.new(f"{car['id']}.tyres", wpx * len(images), hpx, alpha=True)
    out.pixels.foreach_set(strip.ravel())
    out.filepath_raw = os.path.join(renders, f"{car['id']}.tyres.png")
    out.file_format = "PNG"
    out.save()
    for p, img in zip(shots, images):
        bpy.data.images.remove(img)
        os.remove(p)


# ------------------------------------------------------------------ main

def split_car(car, renders):
    row = {"generator": f"split_tyres.py v{VERSION}", "input": os.path.basename(car["path"]), "modified": False}
    if car["opts"].get("reject"):
        row.update({"status": "fallback", "reason": "review", "detail": car["opts"]["reject"]})
        return row
    if licence_nd(car):
        row.update({"status": "fallback", "reason": "licence-ND", "detail": f"licencia {car.get('licence')} / allowRecolor={car.get('allow_recolor')}: el GLB no se toca"})
        return row
    find_steering.import_glb(car["path"])
    empties = {name: bpy.data.objects.get(name) for name in WHEELS}
    if not all(empties.values()):
        row.update({"status": "fallback", "reason": "wheels", "detail": "el GLB no tiene los cuatro nodos de rueda (ruedas fijas)"})
        return row
    opts = car["opts"]
    wheels, masks, parts_of = {}, {}, {}
    for name, empty in empties.items():
        parts = wheel_polygons(empty)
        own = (opts.get("wheels") or {}).get(name, {})
        measured, mask = measure_wheel(parts, car["radius"].get(name), own.get("rimShare", car["rim_share"]), opts)
        wheels[name] = measured
        masks[name] = mask
        parts_of[name] = parts
    row["wheels"] = wheels
    failed = next((w for w in wheels.values() if w["status"] != "split"), None)
    if failed is not None:
        row.update({"status": "fallback", "reason": failed["reason"], "detail": failed.get("detail")})
        return row
    row.update({"status": "split", "modified": True})
    if DRY:
        return row
    material = rubber_material(opts)
    tyres = []
    for name, empty in empties.items():
        # The body's tyre polygons, measured again for each wheel (a separation renumbers the body's polygons).
        under = {o.name for e in empties.values() for o in e.children_recursive}
        body_objects = [o for o in mesh_objects() if o.name not in under]
        body = wheel_polygons(empty, body_objects)
        body_masks = body_tyre_masks(body, wheels[name], opts)
        wheels[name]["bodyFaces"] = int(sum(int(m.sum()) for m in body_masks))
        mesh = separate_tyre(empty, parts_of[name] + body, masks[name] + body_masks, "tyre_" + name.split("_")[1], material)
        if mesh is None:
            row.update({"status": "fallback", "reason": "faces", "detail": f"separación vacía en {name}", "modified": False})
            return row
        tyres.append(mesh)
    if renders:
        os.makedirs(renders, exist_ok=True)
        try:
            render_strip(car, row, tyres, renders)
        except Exception as error:  # noqa: BLE001
            log("render", car["id"], error)
    row["triangles"] = []
    lods = sorted(car["lods"], reverse=True)
    for level, ratio in enumerate(lods):
        previous = lods[level - 1] if level else lods[0]
        decimate(mesh_objects(), ratio / previous)
        path = os.path.join(car["out"], f"{car['id']}.lod{level}.tyres.glb")
        export(path)
        row["triangles"].append({"level": level, "total": sum(tri_count(o) for o in mesh_objects()),
                                 "tyres": sum(tri_count(o) for o in tyres), "file": os.path.basename(path)})
    return row


def main():
    out, cars, renders = parse()
    results = {}
    for car in cars:
        try:
            row = split_car(car, None if DRY else renders)
        except Exception as error:  # noqa: BLE001
            row = {"generator": f"split_tyres.py v{VERSION}", "status": "fallback", "reason": "error", "detail": str(error), "modified": False}
        row["opts"] = {k: v for k, v in car["opts"].items() if not k.startswith("_")}
        row["digest"] = car.get("digest")
        row["dry"] = DRY
        results[car["id"]] = row
        fl = (row.get("wheels") or {}).get("wheel_fl", {})
        log(car["id"], row["status"], row.get("reason", ""), fl.get("rimM"), fl.get("radiusM"), fl.get("coverage"), row.get("detail", ""))
        write_json(os.path.join(car["out"], f"{car['id']}.tyres.json"), row)
    write_json(out, results)


if __name__ == "__main__":
    main()
