"""Los alerones móviles de cada coche GLB como nodos propios (HUD-PIT HP-3; RF-3D-01, RF-3D-05, RF-3D-06, RF-SIM-08,
SRS 6.2 aero activa 2026; RNF-02, RNF-03, RNF-04; ADR-001).

Uso:
  blender -b --python-exit-code 1 --python split_flaps.py -- <salida.json> @<fichero con el resto de argumentos, uno por línea>

  Argumentos por coche (el bloque empieza con el LOD0 de entrada: <id>.lod0.steer.glb si el volante está separado y al
  día, si no <id>.lod0.glb):
    <entrada.glb> --id <id> --wheelbase <m> --lods <r0>,<r1>,<r2> --out <carpeta>
    [--front 1]           también las aletas delanteras (aero activa: assets.config.json lo decide por la fila de la era
                          de cameras.json aeroFlaps, nunca por el año)
    [--licence <spdx>] [--allow-recolor 0|1]   una licencia ND o allowRecolor=false: fallback "licence-ND" sin tocar el GLB
    [--gap-mm <mm>] [--max-angle <rad>] [--front-angle <rad>]   solo para los renders (el flap abierto como lo abre la vista)
    [--opts <json>]       umbrales (assets.config.json flaps.split, con flaps.review.<id> encima)
    [--digest <hex>]      huella de las entradas (build_assets.py la guarda para no repetir un coche ya separado)
  Globales: [--renders <carpeta>] [--dry]
    --dry       solo mide: estado, motivo, cuerda y bisagra en <id>.aero.json y la salida, sin exportar GLB ni renders
    --renders   por coche <id>.flaps.png: corte lateral con el flap cerrado y abierto (flap en rojo) y vista 3/4 trasera
                (y 3/4 delantera con las aletas abiertas si hay aero activa), para la revisión humana posterior

Por qué geométrico (HUD-PIT §4.1): normalize_car.py une todo lo que no es rueda en `body` y los nombres se pierden. Pasos:

  1. Placas laterales del alerón trasero: los triángulos con la normal casi en ±X detrás del eje trasero y por encima de
     rearMinHeightM; el plano dominante de cada lado (histograma de |x| por área) y su cara interior dan xInner.
  2. Volumen V entre placas: |x| <= xInner - endplateMarginM, y >= rearMinHeightM, z >= eje trasero. Solo los triángulos
     con las tres esquinas dentro (se corta por volumen, la regla de split_steering "triángulos dentro de V"): placas,
     cuello de cisne, pilar y actuador se quedan en el coche aunque estén soldados a los elementos.
  3. Piezas sueltas de lo cortado (find_steering.loose_parts, soldadas a 0,1 mm) agrupadas por su caja en el perfil
     lateral (YZ): una pieza que cae dentro de la caja de otra (calcas, capas de librea, tornillos) va con ella. Un
     elemento es un grupo que cubre al menos elementSpanShare del ancho de V. El plano principal es el elemento con el
     borde de ataque más adelantado (z mínima); los flaps, el resto (en un alerón de tres elementos, como el de 2026, los
     dos de arriba se mueven juntos, como en el coche procedural). Un elemento repetido (una copia abierta del flap junto
     a la cerrada, con la misma envergadura y cuerda y girada sobre el mismo borde) se descarta del nodo y se borra de la
     malla: la copia cerrada es la que se mueve (HUD-PIT §4.2 paso 4).
  4. Bisagra en el borde de salida del flap, en el eje del coche (x = 0): nodo vacío `aero_flap_rear` con el origen en
     ella y los ejes del GLB (girar sobre su X local con signo +1 levanta el borde de ataque, como el procedural); la
     malla es su hijo sin transformación (Meshopt reescribe la traslación del nodo que lleva malla). chordM = distancia
     de la bisagra al borde de ataque en el perfil.
  5. Delanteras (solo con --front): por cada lado, V entre el morro y la placa delantera, por delante del eje delantero
     (frontAheadOfAxleM) y por debajo de frontMaxHeightM; mismos grupos; plano principal el más adelantado; nodos
     `aero_flap_front_l` / `aero_flap_front_r` con la bisagra en el borde de ataque de sus flaps (signo +1 baja el borde
     de salida: el alerón se aplana).
  6. Aceptación automática (umbrales en assets.config.json flaps.split): chordM en [minChordM, maxChordM]; bisagra detrás
     del eje trasero y a más de rearMinHeightM; triángulos del nodo en [minTriangles, maxTriangles]; nodo entero dentro de
     V; sin placa (área con normal en ±X <= endplateShareMax del nodo). Lo primero que falla da el motivo (chord, hinge,
     triangles, volume, endplate; elements si no hay flap que separar). Las delanteras de 2026 pasan las mismas pruebas
     (motivo con prefijo front-).
  7. Exporta <id>.lod0.aero.glb y, diezmando como normalize_car.py (colapso encadenado con --lods), lod1/lod2: los
     flaps (y el volante, si venía separado) siguen siendo nodos propios en cada LOD. Nada se borra salvo la copia
     abierta del paso 3: con los nodos a 0 el coche es el de antes, sin agujeros.

Determinista (RNF-05): mismas entradas, mismos triángulos, mismas cifras.
"""

import json
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args, write_json  # noqa: E402
import find_steering  # noqa: E402

VERSION = 1
DRY = False
REAR = "aero_flap_rear"
FRONT = {-1: "aero_flap_front_l", 1: "aero_flap_front_r"}
# Defaults of assets.config.json flaps.split (build_assets.py always passes them; only for a bare run).
DEFAULTS = {
    "rearMinHeightM": 0.7, "endplateMarginM": 0.02, "minChordM": 0.15, "maxChordM": 0.45, "frontAheadOfAxleM": 0.1,
    "minTriangles": 50, "maxTriangles": 20000,
    "endplateNormal": 0.85, "endplateShareMax": 0.12, "elementSpanShare": 0.6, "pieceSpanShare": 0.25,
    "overlayPadM": 0.006, "overlayShare": 0.85, "frontMaxHeightM": 0.5, "frontMinChordM": 0.06,
    "noseSearchM": 0.3, "plateSearchM": 0.45, "twinChordShare": 0.12, "twinSpanShare": 0.1,
    "wholePieceShare": 0.85, "volumeToleranceM": 0.03, "mainProfileShare": 0.6,
}
# glTF (Y up) -> Blender (Z up): (x, y, z) -> (x, -z, y).
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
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
            elif key in ("wheelbase", "gap-mm", "max-angle", "front-angle"):
                car[key.replace("-", "_")] = float(value)
            elif key == "lods":
                car["lods"] = [float(v) for v in value.split(",")]
            elif key == "front":
                car["front"] = value == "1"
            elif key == "allow-recolor":
                car["allow_recolor"] = value == "1"
            elif key == "opts":
                car["opts"] = {**DEFAULTS, **json.loads(value)}
            else:
                raise SystemExit(f"argumento desconocido {a}")
            i += 2
        else:
            cars.append({"path": a, "opts": dict(DEFAULTS), "front": False, "allow_recolor": True})
            i += 1
    return out, cars, renders


def licence_nd(car):
    """A licence that forbids derivatives (CC BY-ND, any ND) or allowRecolor=false (SRS 3.3, RF-3D-06)."""
    return bool(ND.search(car.get("licence") or "")) or not car.get("allow_recolor", True)


# ------------------------------------------------------------------ geometry

def plate_faces(centre, area, normal, region, side_min, opts):
    """Inner and outer face |x| of the endplates in `region`: the dominant ±X plane by area (5 mm bins), then the
    area-weighted 5th and 95th percentiles of the faces within 3 cm of it (an endplate has an inner and an outer
    face). (None, None) without one."""
    sel = region & (np.abs(normal[:, 0]) >= opts["endplateNormal"]) & (np.abs(centre[:, 0]) >= side_min)
    if area[sel].sum() < 1e-3:
        return None, None
    ax, w = np.abs(centre[sel, 0]), area[sel]
    bins = np.floor(ax / 0.005).astype(int)
    totals = np.bincount(bins - bins.min(), weights=w)
    peak = (int(np.argmax(totals)) + bins.min() + 0.5) * 0.005
    near = np.abs(ax - peak) <= 0.03
    order = np.argsort(ax[near])
    cum = np.cumsum(w[near][order])
    values = ax[near][order]
    return float(values[np.searchsorted(cum, cum[-1] * 0.05)]), float(values[min(len(values) - 1, np.searchsorted(cum, cum[-1] * 0.95))])


def box_yz(c, g):
    p = c[g].reshape(-1, 3)
    return p.min(axis=0), p.max(axis=0)


def contain(inner_lo, inner_hi, outer_lo, outer_hi, pad, axes=(1, 2)):
    """Share of the inner box (on `axes`) inside the outer box padded by `pad`."""
    share = 1.0
    for k in axes:
        lo, hi = max(inner_lo[k], outer_lo[k] - pad), min(inner_hi[k], outer_hi[k] + pad)
        span = max(inner_hi[k] - inner_lo[k], 1e-6)
        share *= max(0.0, hi - lo) / span
    return share


def loose_groups(c, idx):
    """The loose pieces of the triangles `idx`: a list of index arrays (into c)."""
    if len(idx) == 0:
        return []
    labels = find_steering.loose_parts(c[idx])
    order = np.argsort(labels, kind="stable")
    cuts = np.flatnonzero(np.diff(labels[order])) + 1
    return [idx[g] for g in np.split(order, cuts)]


def cut_by_volume(c, area, normal, near, inside, plate, opts):
    """The triangles of the volume (module docstring, step 2), by loose piece of the region `near` (the volume and a
    little round it): a piece with at least wholePieceShare of its area inside the volume (by triangle centre) and no
    endplate faces goes whole (a low-poly flap whose few long triangles run into the endplate); any other piece (an
    element welded to its endplates, the swan neck, the pillar) keeps only its triangles inside that are not endplate
    faces. Returns the index array."""
    keep = []
    for g in loose_groups(c, np.where(near)[0]):
        a = area[g]
        total = max(float(a.sum()), 1e-12)
        share_in = float(a[inside[g]].sum()) / total
        plate_share = float(a[plate[g]].sum()) / total
        if share_in >= opts["wholePieceShare"] and plate_share <= opts["endplateShareMax"]:
            keep.append(g)
        else:
            keep.append(g[inside[g] & ~plate[g]])
    return np.concatenate(keep) if keep else np.zeros(0, dtype=np.int64)


def elements_of(c, area, idx, width, opts):
    """Loose pieces of the triangles `idx` (already cut by the volume) grouped into wing elements (module docstring,
    step 3): [{tris, lo, hi, span, area}] sorted by leading edge (z min, front first)."""
    pieces = []
    for tris in loose_groups(c, idx):
        lo, hi = box_yz(c, tris)
        pieces.append({"tris": tris, "lo": lo, "hi": hi, "area": float(area[tris].sum()), "xspan": float(hi[0] - lo[0])})
    pieces.sort(key=lambda p: (-p["area"], float(p["lo"][2]), float(p["lo"][1])))
    groups = []
    for p in pieces:
        best, share = None, 0.0
        for g in groups:
            s = contain(p["lo"], p["hi"], g["lo"], g["hi"], opts["overlayPadM"])
            if p["xspan"] < opts["pieceSpanShare"] * width:
                s = min(s, contain(p["lo"], p["hi"], g["lo"], g["hi"], opts["overlayPadM"], axes=(0,)))
            if s > share:
                best, share = g, s
        if best is not None and share >= opts["overlayShare"]:
            best["tris"] = np.concatenate([best["tris"], p["tris"]])
            best["xs"].append((float(p["lo"][0]), float(p["hi"][0])))
            best["area"] += p["area"]
            best["pieces"] += 1
            continue
        if p["xspan"] >= opts["pieceSpanShare"] * width:
            # core: the element's own (largest) piece, what the hinge and the chord are measured on (not its decals,
            # bolts or the end of an actuator that sit in its box).
            groups.append({"tris": p["tris"], "core": p["tris"], "lo": p["lo"].copy(), "hi": p["hi"].copy(), "area": p["area"],
                           "xs": [(float(p["lo"][0]), float(p["hi"][0]))], "pieces": 1})
    out = []
    for g in groups:
        # Coverage of the volume's width by the group's pieces (a flap in two halves still spans it).
        xs = sorted(g["xs"])
        covered, end = 0.0, -1e9
        for a, b in xs:
            if b > end:
                covered += b - max(a, end)
                end = b
        g["span"] = covered / max(width, 1e-6)
        if g["span"] >= opts["elementSpanShare"]:
            lo, hi = box_yz(c, g["tris"])
            g["lo"], g["hi"] = lo, hi
            out.append(g)
    out.sort(key=lambda g: (float(g["lo"][2]), float(g["lo"][1])))
    return out


def section(tri, x0):
    """Points where the triangles `tri` (n, 3, 3) cross the plane x = x0: the ends of each section segment."""
    d = tri[:, :, 0] - x0
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        cross = (d[:, a] * d[:, b]) < 0
        if cross.any():
            t = d[cross, a] / (d[cross, a] - d[cross, b])
            out.append(tri[cross, a] + (tri[cross, b] - tri[cross, a]) * t[:, None])
    return np.concatenate(out) if out else np.zeros((0, 3))


def profile(c, elements, planes):
    """The elements' own pieces (core) cut by the planes x = each of `planes`: the section points the hinge and the
    chord are measured on (a section, not the vertices: a low-poly flap has vertices only at its tips, and a dense
    detail in the middle - an actuator mount - would stand for the whole flap). All the core's vertices if no plane
    cuts it."""
    tri = c[np.concatenate([e["core"] for e in elements])]
    pts = [section(tri, x0) for x0 in planes]
    pts = np.concatenate(pts) if pts else np.zeros((0, 3))
    return pts if len(pts) >= 4 else tri.reshape(-1, 3)


def chord_of(points, hinge):
    """Distance on the YZ profile from the hinge to the farthest point of the flap (its other edge)."""
    d = np.hypot(points[:, 1] - hinge[1], points[:, 2] - hinge[2])
    return float(d.max())


def twin_of(a, b, opts):
    """Two flap elements that are the same flap twice (an open copy beside the closed one): same span within
    twinSpanShare and same YZ chord-box diagonal within twinChordShare, sharing the trailing edge."""
    da = math.hypot(*(a["hi"][1:] - a["lo"][1:]))
    db = math.hypot(*(b["hi"][1:] - b["lo"][1:]))
    same_chord = abs(da - db) <= opts["twinChordShare"] * max(da, db)
    same_span = abs(a["span"] - b["span"]) <= opts["twinSpanShare"]
    same_te = abs(a["hi"][2] - b["hi"][2]) <= 0.02
    return same_chord and same_span and same_te


def rear_flap(c, area, normal, car):
    """Rear flap of the car (module docstring, steps 1-4 and 6): a measurement dict with status split or fallback."""
    opts = car["opts"]
    centre = c.mean(axis=1)
    hub = 0.0  # normalize_car.py: the origin is on the rear axle.
    region = (centre[:, 2] > hub) & (centre[:, 1] >= opts["rearMinHeightM"] - 0.15)
    review = opts.get("volume") or {}
    x_inner, x_outer = plate_faces(centre, area, normal, region, 0.2, opts)
    if review.get("xInner"):
        x_inner, x_outer = review["xInner"], max(review["xInner"], x_outer or 0.0)
    out = {"part": "rear"}
    if not x_inner:
        return {**out, "status": "fallback", "reason": "volume", "detail": "sin placas laterales detrás del eje trasero"}
    xlim = x_inner - opts["endplateMarginM"]
    ymin = review.get("yMin", opts["rearMinHeightM"])
    zmin = review.get("zMin", hub)
    above = (centre[:, 1] >= ymin) & (centre[:, 2] >= zmin)
    inside = above & (np.abs(centre[:, 0]) <= xlim)
    near = above & (np.abs(centre[:, 0]) <= x_outer + opts["volumeToleranceM"])
    plate = (np.abs(normal[:, 0]) >= opts["endplateNormal"]) & (np.abs(centre[:, 0]) >= xlim - opts["volumeToleranceM"])
    idx = cut_by_volume(c, area, normal, near, inside, plate, opts)
    out.update({"xInnerM": round(x_inner, 4), "xOuterM": round(x_outer, 4), "volume": {"xMaxM": round(xlim, 4), "yMinM": ymin, "zMinM": zmin}})
    if len(idx) == 0:
        return {**out, "status": "fallback", "reason": "elements", "detail": "nada dentro del volumen entre placas"}
    elements = elements_of(c, area, idx, 2 * xlim, opts)
    out["elements"] = [{"tris": int(len(e["tris"])), "pieces": e["pieces"], "span": round(e["span"], 3),
                        "yM": [round(float(e["lo"][1]), 3), round(float(e["hi"][1]), 3)],
                        "zM": [round(float(e["lo"][2]), 3), round(float(e["hi"][2]), 3)]} for e in elements]
    if len(elements) < 2:
        return {**out, "status": "fallback", "reason": "elements", "detail": f"{len(elements)} elemento(s) entre placas: sin flap que separar"}
    # The mainplane: the most forward of the elements with a profile (YZ box diagonal) of at least mainProfileShare of
    # the largest (in 2026 the middle element can be the largest); the flaps: the elements behind it (their trailing
    # edge at or past its own) and above it. A small piece ahead of or below it (the top of the crash structure, a beam
    # just over rearMinHeightM: 2019 Ferrari, 2020 Mercedes, 2021 Alpine) is neither.
    diag = lambda e: math.hypot(*(e["hi"][1:] - e["lo"][1:]))  # noqa: E731
    big = max(diag(e) for e in elements)
    main = min((e for e in elements if diag(e) >= opts["mainProfileShare"] * big), key=lambda e: (float(e["lo"][2]), float(e["lo"][1])))
    cy = lambda e: (e["lo"][1] + e["hi"][1]) / 2  # noqa: E731
    flaps = [e for e in elements if e is not main and e["hi"][2] >= main["hi"][2] - 0.005 and cy(e) > cy(main)]
    dropped = []
    # An open copy of the flap beside the closed one (the 2016 Red Bull's TAG_DRS_ON family): keep the lowest.
    keep = []
    for f in sorted(flaps, key=lambda e: float(e["lo"][1])):
        twin = next((k for k in keep if twin_of(k, f, opts)), None)
        if twin is not None:
            dropped.append(f)
        else:
            keep.append(f)
    flaps = keep
    flaps = [f for f in flaps if (f["lo"][1] + f["hi"][1]) / 2 > (main["lo"][1] + main["hi"][1]) / 2]
    if not flaps:
        return {**out, "status": "fallback", "reason": "elements", "detail": "ningún elemento por encima del plano principal"}
    tris = np.concatenate([f["tris"] for f in flaps])
    # Sections half-way to each endplate (the centre often carries the DRS actuator's mount).
    pts = profile(c, flaps, (-xlim * 0.5, xlim * 0.5))
    te = float(pts[:, 2].max())
    if review.get("hinge"):
        hy, hz = review["hinge"]
    else:
        hy, hz = float(pts[pts[:, 2] >= te - 0.006, 1].mean()), te
    hinge = [0.0, round(hy, 4), round(hz, 4)]
    chord = chord_of(pts, hinge)
    p = c[tris].reshape(-1, 3)
    out.update({"tris": tris, "dropped": np.concatenate([d["tris"] for d in dropped]) if dropped else np.zeros(0, dtype=np.int64),
                "hingeM": hinge, "chordM": round(chord, 4), "flapElements": len(flaps), "droppedTwins": len(dropped),
                "extentM": {"x": round(float(np.abs(p[:, 0]).max()), 3), "y": [round(float(p[:, 1].min()), 3), round(float(p[:, 1].max()), 3)],
                            "z": [round(float(p[:, 2].min()), 3), round(float(p[:, 2].max()), 3)]}})
    tol = opts["volumeToleranceM"]
    return {**out, **accept(c, area, normal, tris, hinge, chord, (0.0, x_outer + tol, ymin - tol, zmin - tol, 1e9), opts, "rear")}


def accept(c, area, normal, tris, hinge, chord, bounds, opts, part):
    """The automatic acceptance of one flap node (module docstring, step 6). `bounds` (x_lo, x_hi, y_min, z_min, z_max)
    is the volume on |x| (with volumeToleranceM where a whole piece runs into its endplate) every vertex must be in."""
    pre = "" if part == "rear" else "front-"
    lo_chord = opts["minChordM"] if part == "rear" else opts["frontMinChordM"]
    if not (lo_chord <= chord <= opts["maxChordM"]):
        return {"status": "fallback", "reason": pre + "chord", "detail": f"cuerda {chord:.3f} m fuera de [{lo_chord}, {opts['maxChordM']}]"}
    if part == "rear" and not (hinge[2] > 0.0 and hinge[1] > opts["rearMinHeightM"]):
        return {"status": "fallback", "reason": "hinge", "detail": f"bisagra en y={hinge[1]:.3f}, z={hinge[2]:.3f}: no detrás del eje trasero por encima de {opts['rearMinHeightM']} m"}
    if part == "front" and not (hinge[2] < opts["_frontLimitZ"]):
        return {"status": "fallback", "reason": "front-hinge", "detail": f"bisagra en z={hinge[2]:.3f}: no por delante del eje delantero"}
    n = int(len(tris))
    if not (opts["minTriangles"] <= n <= opts["maxTriangles"]):
        return {"status": "fallback", "reason": pre + "triangles", "detail": f"{n} triángulos fuera de [{opts['minTriangles']}, {opts['maxTriangles']}]"}
    p = c[tris].reshape(-1, 3)
    x_lo, x_hi, y_min, z_min, z_max = bounds
    ax = np.abs(p[:, 0])
    eps = 1e-6
    if not ((ax >= x_lo - eps).all() and (ax <= x_hi + eps).all() and (p[:, 1] >= y_min - eps).all()
            and (p[:, 2] >= z_min - eps).all() and (p[:, 2] <= z_max + eps).all()):
        return {"status": "fallback", "reason": pre + "volume", "detail": "el nodo sale del volumen entre placas"}
    a = area[tris]
    plate = float(a[np.abs(normal[tris, 0]) >= opts["endplateNormal"]].sum() / max(a.sum(), 1e-12))
    if plate > opts["endplateShareMax"]:
        return {"status": "fallback", "reason": pre + "endplate", "detail": f"{plate:.0%} del área con la normal en ±X (placa)"}
    return {"status": "split", "plateShare": round(plate, 4)}


def front_flaps(c, area, normal, car):
    """2026 front flaps, one node per side (module docstring, step 5)."""
    opts = car["opts"]
    centre = c.mean(axis=1)
    front_z = -car["wheelbase"]
    limit_z = front_z - opts["frontAheadOfAxleM"]
    opts["_frontLimitZ"] = limit_z
    region = (centre[:, 2] < limit_z) & (centre[:, 1] < opts["frontMaxHeightM"])
    sides = []
    side_x = np.abs(normal[:, 0]) >= opts["endplateNormal"]
    nose = region & side_x & (np.abs(centre[:, 0]) < opts["noseSearchM"])
    review = opts.get("frontVolume") or {}
    nose_half = review.get("noseHalf")
    if nose_half is None:
        nose_half = float(find_steering.weighted_median(np.abs(centre[nose, 0]), area[nose])) if area[nose].sum() > 1e-4 else 0.15
    plate_x, plate_out = plate_faces(centre, area, normal, region, opts["plateSearchM"], opts)
    if review.get("xInner"):
        plate_x, plate_out = review["xInner"], max(review["xInner"], plate_out or 0.0)
    if not plate_x:
        return [{"part": "front", "status": "fallback", "reason": "front-volume", "detail": "sin placas del alerón delantero"}]
    x0, x1 = nose_half + opts["endplateMarginM"], plate_x - opts["endplateMarginM"]
    tol = opts["volumeToleranceM"]
    for s in (-1, 1):
        sx = centre[:, 0] * s
        inside = region & (sx >= x0) & (sx <= x1)
        near = region & (sx >= x0 - tol) & (sx <= plate_out + tol)
        plate = side_x & ((sx >= x1 - tol) | (sx <= x0 + tol))
        idx = cut_by_volume(c, area, normal, near, inside, plate, opts)
        out = {"part": "front", "side": s, "node": FRONT[s], "volume": {"xFromM": round(x0, 4), "xToM": round(x1, 4), "zMaxM": round(limit_z, 4)}}
        if x1 - x0 < 0.1 or len(idx) == 0:
            sides.append({**out, "status": "fallback", "reason": "front-elements", "detail": "volumen delantero vacío"})
            continue
        elements = elements_of(c, area, idx, x1 - x0, opts)
        out["elements"] = [{"tris": int(len(e["tris"])), "pieces": e["pieces"], "span": round(e["span"], 3),
                            "yM": [round(float(e["lo"][1]), 3), round(float(e["hi"][1]), 3)],
                            "zM": [round(float(e["lo"][2]), 3), round(float(e["hi"][2]), 3)]} for e in elements]
        if len(elements) < 2:
            sides.append({**out, "status": "fallback", "reason": "front-elements", "detail": f"{len(elements)} elemento(s): sin flap que separar"})
            continue
        flaps = elements[1:]
        tris = np.concatenate([f["tris"] for f in flaps])
        # The profile in the middle of the side's span (the tips curl up round the tyre and sweep back).
        mid = s * (x0 + x1) / 2
        pts = profile(c, flaps, (mid,))
        le = float(pts[:, 2].min())
        hy = float(pts[pts[:, 2] <= le + 0.006, 1].mean())
        hinge = [round(mid, 4), round(hy, 4), round(le, 4)]
        chord = chord_of(pts, hinge)
        p = c[tris].reshape(-1, 3)
        out.update({"tris": tris, "hingeM": hinge, "chordM": round(chord, 4), "flapElements": len(flaps),
                    "extentM": {"x": [round(float(np.abs(p[:, 0]).min()), 3), round(float(np.abs(p[:, 0]).max()), 3)],
                                "y": [round(float(p[:, 1].min()), 3), round(float(p[:, 1].max()), 3)],
                                "z": [round(float(p[:, 2].min()), 3), round(float(p[:, 2].max()), 3)]},
                    "plateM": [round(plate_x, 4), round(plate_out, 4)], "noseHalfM": round(nose_half, 4)})
        # A whole flap piece may run into the nose and the endplate by volumeToleranceM (hidden inside them).
        out.update(accept(c, area, normal, tris, hinge, chord, (nose_half - tol, plate_out + tol, -1.0, -1e9, limit_z + tol), opts, "front"))
        sides.append(out)
    return sides


# ------------------------------------------------------------------ separation

def mark(owners, tri_values):
    """A face attribute `flapid` on every owning mesh: 0 stays, 1.. one per node, -1 deleted (a dropped open copy)."""
    offset = 0
    for ob, poly in owners:
        n = len(poly)
        vals = tri_values[offset:offset + n]
        offset += n
        face = np.zeros(len(ob.data.polygons), dtype=np.int32)
        # A polygon takes the value of its triangles (they agree: masks are built from whole loose pieces or whole
        # triangles of the volume; the first non-zero wins otherwise).
        nz = vals != 0
        face[poly[nz]] = vals[nz]
        attr = ob.data.attributes.get("flapid") or ob.data.attributes.new("flapid", "INT", "FACE")
        attr.data.foreach_set("value", face)


def select_faces(ob, value):
    attr = ob.data.attributes.get("flapid")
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


def delete_faces(objects, value):
    for ob in objects:
        if not select_faces(ob, value):
            continue
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
        bpy.ops.mesh.delete(type="FACE")
        bpy.ops.object.mode_set(mode="OBJECT")


def separate(objects, value, hinge_gl, name):
    """The faces marked `value` of every owning mesh into one mesh, child at identity of an empty `name` with its
    origin on the hinge and the GLB's axes (module docstring, step 4)."""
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
    if mesh.parent:
        mesh.parent = None
    target = C @ Matrix.Translation(Vector(hinge_gl)) @ C.inverted()
    mesh.data.transform(target.inverted() @ world)
    pivot = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(pivot)
    pivot.matrix_world = target
    mesh.parent = pivot
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mesh.matrix_basis = Matrix.Identity(4)
    mesh.name = name + "_mesh"
    mesh.data.name = name + "_mesh"
    if mesh.data.attributes.get("flapid"):
        mesh.data.attributes.remove(mesh.data.attributes["flapid"])
    return pivot, mesh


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

def turn(node, base, angle):
    """The node turned by `angle` about its local X (glTF X = Blender X)."""
    node.matrix_world = base @ Matrix.Rotation(angle, 4, "X")


def render_strip(car, nodes, row, renders):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.show_cavity = True
    scene.display.shading.color_type = "OBJECT"
    scene.render.resolution_x, scene.render.resolution_y = 420, 315
    flap_meshes = {mesh for _, mesh in nodes.values()}
    for ob in mesh_objects():
        ob.color = (0.9, 0.1, 0.1, 1.0) if ob in flap_meshes else (0.62, 0.62, 0.62, 1.0)
    rear = row["rear"]
    hinge = rear["hingeM"]
    gap = car.get("gap_mm", 85.0) / 1000.0
    angle = math.asin(min(0.95, gap / max(rear["chordM"], 1e-3)))
    angle = min(angle, car.get("max_angle", angle))
    front_angle = car.get("front_angle", 0.0)
    bases = {name: node.matrix_world.copy() for name, (node, _) in nodes.items()}
    shots = []

    def shoot(eye, target, ortho=None, clip=None, clip_end=50, lens=40):
        find_steering.look_camera(eye, target, lens, ortho=ortho, clip=clip, clip_end=clip_end)
        path = os.path.join(renders, f"{car['id']}.flaps.{len(shots)}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        shots.append(path)

    def pose(open_rear, open_front):
        for name, (node, _) in nodes.items():
            a = (angle if name == REAR else front_angle) * (open_rear if name == REAR else open_front)
            turn(node, bases[name], a)

    # Side section (|x| < 0.25 m: between the endplates, with the flap closed and open), the hinge a little right of
    # the middle (the image's right is the car's front).
    centre = [0.0, hinge[1] - 0.08, hinge[2] - 0.12]
    for share in (0.0, 1.0):
        pose(share, share)
        shoot([3.0, centre[1], centre[2]], centre, ortho=0.6, clip=3.0 - 0.25, clip_end=3.0 + 0.25)
    # Three-quarter rear view, open.
    pose(1.0, 1.0)
    shoot([1.9, hinge[1] + 1.1, hinge[2] + 2.4], [0.0, hinge[1] - 0.1, hinge[2] - 0.2], lens=34)
    if any(name != REAR for name in nodes):
        z = -car["wheelbase"] - 0.6
        shoot([1.6, 1.3, z - 2.4], [0.0, 0.25, z], lens=38)
    pose(0.0, 0.0)
    images = [bpy.data.images.load(p) for p in shots]
    w, h = images[0].size
    strip = np.zeros((h, w * len(images), 4), dtype=np.float32)
    for k, img in enumerate(images):
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        strip[:, k * w:(k + 1) * w] = px.reshape(h, w, 4)
    out = bpy.data.images.new(f"{car['id']}.flaps", w * len(images), h, alpha=True)
    out.pixels.foreach_set(strip.ravel())
    out.filepath_raw = os.path.join(renders, f"{car['id']}.flaps.png")
    out.file_format = "PNG"
    out.save()
    for p, img in zip(shots, images):
        bpy.data.images.remove(img)
        os.remove(p)


# ------------------------------------------------------------------ main

def public_part(m):
    """The measurement without its triangle arrays (what goes to the JSON)."""
    return {k: v for k, v in m.items() if k not in ("tris", "dropped")}


def split_car(car, renders):
    row = {"generator": f"split_flaps.py v{VERSION}", "input": os.path.basename(car["path"]), "modified": False}
    if car["opts"].get("reject"):
        row.update({"status": "fallback", "reason": "review", "detail": car["opts"]["reject"]})
        return row
    if licence_nd(car):
        row.update({"status": "fallback", "reason": "licence-ND", "detail": f"licencia {car.get('licence')} / allowRecolor={car.get('allow_recolor')}: el GLB no se toca"})
        return row
    meshes = find_steering.import_glb(car["path"])
    body = [m for m in meshes if not m.name.startswith(("wheel_", "steering_wheel"))]
    owners = []
    c, _ = find_steering.triangles(body, owners)
    _, area, normal = find_steering.frame_of(c)
    rear = rear_flap(c, area, normal, car)
    row["rear"] = public_part(rear)
    fronts = front_flaps(c, area, normal, car) if car["front"] else []
    if fronts:
        row["front"] = [public_part(f) for f in fronts]
    failed = rear if rear["status"] != "split" else next((f for f in fronts if f["status"] != "split"), None)
    if failed is not None:
        row.update({"status": "fallback", "reason": failed["reason"], "detail": failed.get("detail")})
        return row
    row.update({"status": "split", "modified": True})
    if DRY:
        return row
    values = np.zeros(len(c), dtype=np.int32)
    values[rear["tris"]] = 1
    if len(rear["dropped"]):
        values[rear["dropped"]] = -1
    for k, f in enumerate(fronts):
        values[f["tris"]] = 2 + k
    objects = [ob for ob, _ in owners]
    mark(owners, values)
    delete_faces(objects, -1)
    nodes = {REAR: separate(objects, 1, rear["hingeM"], REAR)}
    for k, f in enumerate(fronts):
        nodes[f["node"]] = separate(objects, 2 + k, f["hingeM"], f["node"])
    if any(v is None for v in nodes.values()):
        row.update({"status": "fallback", "reason": "elements", "detail": "separación vacía en Blender", "modified": False})
        return row
    for ob in objects:
        if ob.data.attributes.get("flapid"):
            ob.data.attributes.remove(ob.data.attributes["flapid"])
    if renders:
        os.makedirs(renders, exist_ok=True)
        try:
            render_strip(car, nodes, row, renders)
        except Exception as error:  # noqa: BLE001
            log("render", car["id"], error)
    row["triangles"] = []
    lods = sorted(car["lods"], reverse=True)
    for level, ratio in enumerate(lods):
        previous = lods[level - 1] if level else lods[0]
        decimate(mesh_objects(), ratio / previous)
        path = os.path.join(car["out"], f"{car['id']}.lod{level}.aero.glb")
        export(path)
        row["triangles"].append({"level": level, "total": sum(tri_count(o) for o in mesh_objects()),
                                 "flaps": {name: tri_count(mesh) for name, (_, mesh) in nodes.items()},
                                 "file": os.path.basename(path)})
    return row


def main():
    out, cars, renders = parse()
    results = {}
    for car in cars:
        try:
            row = split_car(car, None if DRY else renders)
        except Exception as error:  # noqa: BLE001
            row = {"generator": f"split_flaps.py v{VERSION}", "status": "fallback", "reason": "error", "detail": str(error), "modified": False}
        row["opts"] = {k: v for k, v in car["opts"].items() if not k.startswith("_")}
        row["digest"] = car.get("digest")
        row["dry"] = DRY
        results[car["id"]] = row
        rear = row.get("rear", {})
        log(car["id"], row["status"], row.get("reason", ""), rear.get("chordM"), rear.get("hingeM"), row.get("detail", ""))
        # One JSON per car next to its LODs: build_assets.py merges them (and skips cars already split).
        write_json(os.path.join(car["out"], f"{car['id']}.aero.json"), row)
    write_json(out, results)


if __name__ == "__main__":
    main()
