"""Gradas de un circuito GLB -> filas de asiento por grada para el público (RF-3D-01, RF-3D-04, RNF-02, RNF-03).

Uso:
  blender -b --python extract_stands.py -- <circuito preparado.glb> <spline alineada.json> <anchos.json> <salida stands.json>
          [--preview <cenital.png>] [--size 1800] [--dmax 150] [--sstep 2] [--dstep 0.5]

Entradas en las mismas coordenadas glTF que extract_kerbs.py: el GLB preparado (`.cache/out/circuits/<id>.glb`), la
spline alineada (`.cache/splines/<id>.json`, puntos [x, y, z] cada 2 m desde la meta en el sentido de carrera) y sus
anchos (`.cache/splines/<id>.widths.json`, `left`/`right` en metros hasta la línea pintada del borde).

Cómo se encuentra una grada (los materiales de los GLB casi nunca tienen nombres útiles; manda la geometría):

1. Columnas verticales a los dos lados de la pista: cada `sstep` puntos de la spline (2 = cada 4 m) y cada `dstep` m
   desde el borde pintado hasta `dmax` m de la spline. Una columna cuyo punto de pista más cercano es otro tramo (una
   horquilla) se descarta: su grada es de ese tramo.
2. En cada columna se lanzan rayos hacia abajo atravesando la malla (BVH de Blender) y se guardan todas las
   superficies: techo, asiento, sótano, suelo.
3. Superficie de asiento = la más baja que esté al menos `MIN_ABOVE_ROAD` m por encima de la pista, mire hacia arriba
   (normal z > `MIN_UP`) y tenga al menos `MIN_CLEAR` m libres encima (bajo un techo, el techo no cuenta; el techo
   es la de arriba y nunca la más baja).
4. Perfil por corte (un punto de spline y un lado): las superficies de asiento a lo largo de la distancia a la pista.
   Un tramo continuo es grada si sube hacia fuera: fondo >= `MIN_DEPTH` m, subida >= `MIN_RISE` m, pendiente
   (ajuste lineal) entre `SLOPE` (11-52°), casi monótono y con poco residuo; y además es una estructura, no una
   ladera: escalonado (las huellas de los peldaños son horizontales: normal z >= `STEP_UP` en `MIN_STEPPED` de las
   muestras, una ladera inclinada da cos(pendiente) < 0,97), o bajo techo (`MIN_COVERED` de las muestras con otra
   superficie encima: una grada cubierta), o con un material que se llame como una grada (`NAME_HINT`).
   Si no, decide el color visto desde arriba (render cenital sin luz, como extract_kerbs.py): el trozo más largo que
   no es hierba tiene que seguir siendo grada por sí solo y tener detalle (desviación de luminancia entre vecinos a
   0,35 m >= `MIN_BUSY`: asientos o público pintado); una ladera de hierba, un tejado liso o un muro no lo tienen.
5. Los cortes aceptados se unen a lo largo de la pista (mismo lado, frente parecido) y una grada de menos de
   `MIN_SLICES` cortes se descarta (un talud, un tejado inclinado suelto).

Salida: `{generator, version, splineId, frame, lengthM, status, stands: [{id, side, fromM, toM, slices: [[s, fx, fy,
fz, bx, by, bz]], profileStepM, profile: [dh...], slopeDeg, stepped, below, nameHint, rows, seats}], review}`. Por
corte: metros de spline, el frente (primera fila) y el fondo (última fila) en glTF; `profile` es la altura de cada
muestra de fondo sobre el frente (mediana de los cortes), de donde el visor saca la altura de cada fila de asientos.
`status`: "detected" con gradas, "none" sin ninguna (el visor pone entonces gradas procedurales en la recta y las
curvas lentas, three/crowd/proceduralStands.js).
"""

import json
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, log, script_args, world_bbox, write_json  # noqa: E402
from extract_kerbs import render_tiles  # noqa: E402

VERSION = 3
STEP = 2.0              # m entre puntos de la spline alineada
MIN_ABOVE_ROAD = 0.45   # m sobre la pista para no ser suelo
MIN_UP = 0.6            # normal z mínima de una superficie de asiento (mirando arriba)
MIN_CLEAR = 1.1         # m libres encima de un asiento (sentado ~1,2 m; bajo un techo)
STEP_UP = 0.97          # normal z de una huella de peldaño
MIN_DEPTH = 3.0         # m de fondo de una grada
MIN_RISE = 1.8          # m de subida
SLOPE = (0.2, 1.3)      # pendiente dh/dd (11°-52°)
MIN_MONO = 0.8          # cuota de pasos que no bajan
MAX_RESID = 0.6         # m de residuo RMS del ajuste lineal
MIN_STEPPED = 0.55
MIN_BELOW = 0.5
MIN_COVERED = 0.6       # cuota de muestras con techo encima
MAX_JUMP = 2.6          # m de subida entre dos muestras seguidas dentro de un tramo (el frente de un anfiteatro alto)
MAX_DROP = 0.35         # m de bajada entre dos muestras seguidas
PEAK_DROP = 0.15        # m de bajada desde el máximo que cierra un trozo que sube
MAX_FLAT = 10           # muestras planas seguidas (5 m) que cierran un trozo (un vomitorio o un paseo entre anfiteatros no)
MAX_HOLE = 2            # muestras seguidas sin asiento dentro de un tramo
MIN_SLICES = 4          # cortes (cada sstep puntos) de una grada
JOIN_FRONT_M = 4.0      # m de diferencia de frente entre cortes vecinos de la misma grada
MAX_SLICE_GAP = 2       # cortes que pueden faltar dentro de una grada
ROW_PITCH = 0.8         # m de fondo por fila (solo para el recuento de la revisión; el visor usa crowd.json)
SEAT_PITCH = 0.5        # m por asiento (ídem)
LOOSE = "--loose" in sys.argv  # depuración: guarda también los tramos rechazados por el color (en cian)
MAX_GREEN = 0.35        # cuota de muestras verdes (hierba) de un tramo que no es escalonado
MIN_BUSY = 0.045        # desviación típica de luminancia entre vecinos a 0,35 m (público pintado, asientos)
COLOUR_PX = 0.25        # m por píxel del render cenital de color
NAME_HINT = re.compile(r"crowd|stand|tribun|grand|seat|gradin|bleacher|spectat|public|zuschauer|terrace|grada", re.I)


def parse():
    args = script_args()
    if len(args) < 4:
        raise SystemExit(__doc__)
    source, spline_path, widths_path, target = (os.path.abspath(a) for a in args[:4])
    args = [a for a in args if a != "--loose"]
    options = {"preview": None, "size": 1800.0, "dmax": 150.0, "sstep": 2.0, "dstep": 0.5}
    i = 4
    while i < len(args):
        key = args[i].lstrip("-")
        if key not in options:
            raise SystemExit(f"argumento desconocido {args[i]}")
        options[key] = os.path.abspath(args[i + 1]) if key == "preview" else float(args[i + 1])
        i += 2
    return source, spline_path, widths_path, target, options


def gather(meshes, lo, hi):
    """Triángulos de todas las mallas en coordenadas de mundo (Blender) dentro de la caja lo-hi, y su material."""
    verts_all, tris_all, mats_all, names = [], [], [], []
    name_index = {}
    offset = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for ob in meshes:
        a, b = world_bbox([ob])
        if a.x > hi[0] or b.x < lo[0] or a.y > hi[1] or b.y < lo[1]:
            continue
        mesh = ob.evaluated_get(depsgraph).to_mesh()
        mesh.calc_loop_triangles()
        nv = len(mesh.vertices)
        nt = len(mesh.loop_triangles)
        if not nv or not nt:
            ob.evaluated_get(depsgraph).to_mesh_clear()
            continue
        co = np.empty(nv * 3, dtype=np.float64)
        mesh.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        m = np.array(ob.matrix_world)
        co = co @ m[:3, :3].T + m[:3, 3]
        tri = np.empty(nt * 3, dtype=np.int64)
        mesh.loop_triangles.foreach_get("vertices", tri)
        tri = tri.reshape(-1, 3)
        mi = np.empty(nt, dtype=np.int64)
        mesh.loop_triangles.foreach_get("material_index", mi)
        cen = co[tri].mean(axis=1)
        keep = (cen[:, 0] >= lo[0]) & (cen[:, 0] <= hi[0]) & (cen[:, 1] >= lo[1]) & (cen[:, 1] <= hi[1])
        tri = tri[keep]
        mi = mi[keep]
        slots = [s.material.name if s.material else "" for s in ob.material_slots] or [""]
        local = []
        for name in slots:
            if name not in name_index:
                name_index[name] = len(names)
                names.append(name)
            local.append(name_index[name])
        local = np.array(local, dtype=np.int64)
        mats_all.append(local[np.clip(mi, 0, len(local) - 1)])
        verts_all.append(co)
        tris_all.append(tri + offset)
        offset += nv
        ob.evaluated_get(depsgraph).to_mesh_clear()
    verts = np.concatenate(verts_all) if verts_all else np.zeros((0, 3))
    tris = np.concatenate(tris_all) if tris_all else np.zeros((0, 3), dtype=np.int64)
    mats = np.concatenate(mats_all) if mats_all else np.zeros(0, dtype=np.int64)
    return verts, tris, mats, names


def column(bvh, x, y, top, bottom):
    """Todas las superficies bajo (x, y), de arriba abajo: [(z, nz, index)]."""
    hits = []
    z = top
    down = Vector((0, 0, -1))
    for _ in range(8):
        loc, nrm, idx, _dist = bvh.ray_cast(Vector((x, y, z)), down, z - bottom)
        if loc is None:
            break
        hits.append((loc.z, nrm.z, idx))
        z = loc.z - 0.03
    return hits


def seat_of(hits, road, prev=None):
    """(z, nz, below, covered, index) de la superficie de asiento de una columna, o None.

    Candidatas: por encima de la pista, mirando arriba y con sitio encima. Si hay varias, la más baja de la columna
    (el suelo, aunque suba por encima de la pista en un talud) no cuenta: la grada es lo que está encima del suelo.
    Con `prev` (la altura del asiento de la columna anterior del perfil, hacia la pista) se sigue la grada: la
    candidata que sube un peldaño desde ahí, no un forjado interior más bajo (un vestíbulo bajo el anfiteatro alto)."""
    valid = []
    for j in range(len(hits) - 1, -1, -1):
        z, nz, idx = hits[j]
        if z < road + MIN_ABOVE_ROAD or nz < MIN_UP:
            continue
        clear = hits[j - 1][0] - z if j > 0 else 1e9
        if clear < MIN_CLEAR:
            continue
        valid.append(j)
    if len(valid) > 1 and valid[0] == len(hits) - 1:
        valid = valid[1:]
    if not valid:
        return None
    j = valid[0]
    if prev is not None and len(valid) > 1:
        ahead = [k for k in valid if hits[k][0] >= prev - MAX_DROP and hits[k][0] <= prev + MAX_JUMP]
        if ahead:
            j = min(ahead, key=lambda k: abs(hits[k][0] - prev - 0.2))
    z, nz, idx = hits[j]
    below = j < len(hits) - 1 and z - hits[j + 1][0] > 0.4
    return z, nz, below, j > 0, idx


def rising(run):
    """Trozos de un tramo que suben: se corta donde baja más de `PEAK_DROP` m desde el máximo del trozo (el lomo de
    una grada sobre un talud, o su espalda) o tras más de `MAX_FLAT` muestras planas (un paseo, un tejado)."""
    pieces, start, top, flat = [], 0, 0, 0
    for k in range(1, len(run)):
        z = run[k][1]
        flat = flat + 1 if abs(z - run[k - 1][1]) < 0.02 else 0
        if z < run[top][1] - PEAK_DROP or flat > MAX_FLAT:
            pieces.append(run[start:top + 1])
            start = top = k
            flat = 0
            continue
        if z >= run[top][1]:
            top = k
    pieces.append(run[start:top + 1])
    return [p for p in pieces if len(p) >= 4]


def runs_of(samples, dstep):
    """Tramos continuos de un perfil [(d, z, nz, below, hint) | None] que suben hacia fuera."""
    runs, cur, hole = [], [], 0
    for s in samples:
        if s is None:
            hole += 1
            if hole > MAX_HOLE and cur:
                runs.append(cur)
                cur = []
            continue
        if cur:
            dz = s[1] - cur[-1][1]
            if dz > MAX_JUMP or dz < -MAX_DROP:
                runs.append(cur)
                cur = []
        cur.append(s)
        hole = 0
    if cur:
        runs.append(cur)
    out = []
    for run in (piece for raw in runs for piece in rising(raw)):
        if len(run) < 4:
            continue
        d = np.array([r[0] for r in run])
        z = np.array([r[1] for r in run])
        depth = d[-1] - d[0]
        rise = z.max() - z[0]
        if depth < MIN_DEPTH or rise < MIN_RISE:
            continue
        slope, icept = np.polyfit(d, z, 1)
        if not SLOPE[0] <= slope <= SLOPE[1]:
            continue
        resid = float(np.sqrt(np.mean((z - (slope * d + icept)) ** 2)))
        mono = float(np.mean(np.diff(z) >= -0.05))
        if mono < MIN_MONO or resid > MAX_RESID:
            continue
        stepped = float(np.mean([r[2] >= STEP_UP for r in run]))
        below = float(np.mean([r[3] for r in run]))
        hint = float(np.mean([r[4] for r in run]))
        covered = float(np.mean([r[5] for r in run]))
        # Escalonado, con nombre de grada, o una superficie que sube bajo un techo (una grada cubierta): estructura.
        structural = stepped >= MIN_STEPPED or hint >= 0.5 or covered >= MIN_COVERED
        out.append({"structural": structural, "covered": covered, "d0": float(d[0]), "d1": float(d[-1]), "z0": float(z[0]), "z1": float(z[-1]), "d": d, "z": z,
                    "slope": float(slope), "stepped": stepped, "below": below, "hint": hint, "resid": resid})
    return out


def main():
    source, spline_path, widths_path, target, opt = parse()
    sid = os.path.basename(target).split(".")[0]
    spline = json.load(open(spline_path, encoding="utf-8"))
    widths = json.load(open(widths_path, encoding="utf-8"))
    pts_g = np.array(spline["points"], dtype=np.float64)  # glTF x, y(up), z
    n = len(pts_g)
    # glTF -> Blender: (x, y, z) -> (x, -z, y)
    P = np.stack([pts_g[:, 0], -pts_g[:, 2]], axis=1)
    H = pts_g[:, 1]
    T = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    L = np.stack([-T[:, 1], T[:, 0]], axis=1)  # izquierda del sentido de carrera (Blender XY, Z arriba)
    left = np.array(widths.get("left") or [6.0] * n, dtype=np.float64)
    right = np.array(widths.get("right") or [6.0] * n, dtype=np.float64)
    dmax = opt["dmax"]
    dstep = opt["dstep"]
    sstep = max(1, int(opt["sstep"]))

    meshes = import_glb(source)
    lo = P.min(axis=0) - dmax - 20
    hi = P.max(axis=0) + dmax + 20
    verts, tris, mats, names = gather(meshes, lo, hi)
    log(f"{sid}: {len(tris)} triángulos cerca de la pista, {len(names)} materiales")
    hint_of_name = np.array([1 if NAME_HINT.search(name or "") else 0 for name in names] or [0], dtype=np.int8)
    bvh = BVHTree.FromPolygons(verts.tolist(), tris.tolist(), all_triangles=True)
    kd = KDTree(n)
    for i in range(n):
        kd.insert((P[i, 0], P[i, 1], 0.0), i)
    kd.balance()
    top_z = float(verts[:, 2].max()) + 5 if len(verts) else float(H.max()) + 80

    accepted = {1: {}, -1: {}}
    columns = 0
    for i in range(0, n, sstep):
        road = H[i]
        for side in (1, -1):
            edge = left[i] if side == 1 else right[i]
            # Two readings of the same columns: the lowest seat (v1) and the one that follows the stand step by step
            # (v2: past a concourse floor under an upper tier). Their runs are merged, the deepest wins where they
            # overlap: v2 alone lost stands whose seats start above a step of MAX_JUMP.
            plain, tracked = [], []
            prev, missing = None, 0
            d = edge + 1.0
            while d <= dmax:
                x = P[i, 0] + L[i, 0] * side * d
                y = P[i, 1] + L[i, 1] * side * d
                _co, near, dist = kd.find((x, y, 0.0))
                gap = min(abs(near - i), n - abs(near - i))
                if gap > 6 and dist < d - 2.0:
                    plain.append(None)
                    tracked.append(None)
                    d += dstep
                    continue
                columns += 1
                hits = column(bvh, x, y, max(top_z, road + 80), road - 8)
                for out, seat in ((plain, seat_of(hits, road)), (tracked, seat_of(hits, road, prev))):
                    if seat is None:
                        out.append(None)
                        continue
                    z, nz, below, covered, idx = seat
                    hint = int(hint_of_name[mats[idx]]) if idx is not None and idx < len(mats) else 0
                    out.append((d, z - road, nz, below, hint, covered))
                if tracked[-1] is None:
                    missing += 1
                    if missing > MAX_HOLE:
                        prev = None
                else:
                    prev, missing = tracked[-1][1] + road, 0
                d += dstep
            runs = []
            for run in sorted(runs_of(plain, dstep) + runs_of(tracked, dstep), key=lambda r: -(r["d1"] - r["d0"])):
                if all(run["d1"] <= other["d0"] or run["d0"] >= other["d1"] for other in runs):
                    runs.append(run)
            if runs:
                accepted[side][i] = sorted(runs, key=lambda r: r["d0"])
    log(f"{sid}: {columns} columnas, cortes candidatos: izq {len(accepted[1])} der {len(accepted[-1])}")

    # Color: un tramo que no es escalonado (un plano inclinado con público pintado, o con algo debajo) solo es grada si
    # visto desde arriba no es hierba y tiene detalle (asientos, público); una ladera es verde y lisa.
    pending = []
    for side in (1, -1):
        for i, runs in accepted[side].items():
            for run in runs:
                if not run["structural"]:
                    pending.append((side, i, run))
    if pending:
        offs = np.array([[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]])
        chunks = []
        for side, i, run in pending:
            base = P[i][None, :] + L[i][None, :] * side * run["d"][:, None]
            chunks.append((base[:, None, :] + offs[None, :, :]).reshape(-1, 2))
        flat = np.concatenate(chunks)
        workdir = os.path.dirname(target)
        os.makedirs(workdir, exist_ok=True)
        rgb = render_tiles(flat, 400.0, COLOUR_PX, workdir)
        at = 0
        for (side, i, run), chunk in zip(pending, chunks):
            c = rgb[at:at + len(chunk)].reshape(-1, 5, 3)
            at += len(chunk)
            centre = c[:, 0, :]
            green = (centre[:, 1] > centre[:, 0] * 1.04) & (centre[:, 1] > centre[:, 2] * 1.04)
            lum = (c @ np.array([0.299, 0.587, 0.114])).std(axis=1)
            run["green"] = float(green.mean())
            run["busy"] = float(lum.mean())
            # La grada es el trozo más largo que no es hierba (una muestra verde suelta no corta): el talud de
            # delante o de detrás se quita, y el trozo tiene que seguir siendo una grada por sí solo.
            a, best, k = 0, (0, -1), 0
            while k <= len(green):
                if k == len(green) or (green[k] and (k + 1 >= len(green) or green[k + 1])):
                    if k - a > best[1] - best[0]:
                        best = (a, k)
                    a = k + 1
                k += 1
            lo_k, hi_k = best
            if hi_k - lo_k >= 4:
                d, z = run["d"][lo_k:hi_k], run["z"][lo_k:hi_k]
                if d[-1] - d[0] >= MIN_DEPTH and z.max() - z[0] >= MIN_RISE:
                    busy = float(lum[lo_k:hi_k].mean())
                    if busy >= MIN_BUSY:
                        run.update({"d": d, "z": z, "d0": float(d[0]), "d1": float(d[-1]), "z0": float(z[0]),
                                    "z1": float(z[-1]), "busy": busy, "green": float(green[lo_k:hi_k].mean())})
                        run["colour"] = True
                        continue
            run["colour"] = False
    for side in (1, -1):
        for i in list(accepted[side]):
            keep = [r for r in accepted[side][i] if r["structural"] or r.get("colour") or LOOSE]
            for r in keep:
                r["structural"] = bool(r["structural"] or r.get("colour"))
            if keep:
                accepted[side][i] = keep
            else:
                del accepted[side][i]
    log(f"{sid}: cortes con grada: izq {len(accepted[1])} der {len(accepted[-1])}")

    # Unir cortes en gradas a lo largo de la pista.
    stands = []
    for side in (1, -1):
        open_stands = []
        for i in sorted(accepted[side]):
            for run in accepted[side][i]:
                best = None
                for st in open_stands:
                    last_i, last = st["slices"][-1]
                    gap = (i - last_i) // sstep
                    if gap < 1 or gap > MAX_SLICE_GAP + 1:
                        continue
                    if abs(run["d0"] - last["d0"]) <= JOIN_FRONT_M and run["d0"] < last["d1"] and last["d0"] < run["d1"]:
                        best = st
                        break
                if best:
                    best["slices"].append((i, run))
                else:
                    open_stands.append({"side": side, "slices": [(i, run)]})
            open_stands = [st for st in open_stands if (i - st["slices"][-1][0]) // sstep <= MAX_SLICE_GAP + 1 or stands.append(st)]
        stands.extend(open_stands)
    stands = [st for st in stands if len(st["slices"]) >= MIN_SLICES]

    out_stands = []
    for k, st in enumerate(sorted(stands, key=lambda s: (s["slices"][0][0], s["side"]))):
        side = st["side"]
        rows_out = []
        profiles = []
        for i, run in st["slices"]:
            road = H[i]

            def gl(d, dz):
                x = P[i, 0] + L[i, 0] * side * d
                y = P[i, 1] + L[i, 1] * side * d
                return [round(float(x), 2), round(float(road + dz), 2), round(float(-y), 2)]

            f = gl(run["d0"], run["z0"])
            b = gl(run["d1"], run["z1"])
            rows_out.append([round(i * STEP, 1), *f, *b])
            profiles.append(run["z"] - run["z0"])
        depth_n = int(np.median([len(p) for p in profiles]))
        prof = np.full((len(profiles), depth_n), np.nan)
        for r, p in enumerate(profiles):
            m = min(depth_n, len(p))
            prof[r, :m] = p[:m]
        profile = [round(float(v), 2) for v in np.nanmedian(prof, axis=0)]
        length = (st["slices"][-1][0] - st["slices"][0][0]) * STEP + sstep * STEP
        depth = float(np.median([run["d1"] - run["d0"] for _i, run in st["slices"]]))
        rows = int(depth / ROW_PITCH) + 1
        out_stands.append({
            "id": f"{sid}-g{k + 1}", "side": "left" if side == 1 else "right",
            "fromM": round(st["slices"][0][0] * STEP, 1), "toM": round(st["slices"][-1][0] * STEP, 1),
            "slices": rows_out, "profileStepM": dstep, "profile": profile,
            "slopeDeg": round(math.degrees(math.atan(float(np.median([run["slope"] for _i, run in st["slices"]])))), 1),
            "stepped": round(float(np.mean([run["stepped"] for _i, run in st["slices"]])), 2),
            "below": round(float(np.mean([run["below"] for _i, run in st["slices"]])), 2),
            "nameHint": round(float(np.mean([run["hint"] for _i, run in st["slices"]])), 2),
            "rows": rows, "seats": int(length / SEAT_PITCH) * rows,
            "structural": round(float(np.mean([run["structural"] for _i, run in st["slices"]])), 2),
            "green": round(float(np.mean([run.get("green", 0) for _i, run in st["slices"]])), 2),
            "busy": round(float(np.mean([run.get("busy", 0) for _i, run in st["slices"]])), 3),
        })
    total_seats = sum(s["seats"] for s in out_stands)
    log(f"{sid}: {len(out_stands)} gradas, ~{total_seats} asientos")
    result = {
        "generator": "tools/assets/blender/extract_stands.py", "version": VERSION, "splineId": sid,
        "frame": "glTF (x, y arriba, z); s en metros de spline desde la meta en el sentido de carrera",
        "lengthM": spline.get("lengthM"), "status": "detected" if out_stands else "none",
        "stands": out_stands,
        "review": {"columns": columns, "seats": total_seats, "params": {"dmax": dmax, "dstep": dstep, "sstep": sstep}},
    }
    os.makedirs(os.path.dirname(target), exist_ok=True)
    write_json(target, result)
    if opt["preview"]:
        preview(meshes, P, out_stands, opt["preview"], int(opt["size"]))


def preview(meshes, P, stands, target, size):
    """Cenital con la spline en rojo y cada grada detectada en magenta (frente amarillo) por encima de todo."""
    span = float(max(P[:, 0].max() - P[:, 0].min(), P[:, 1].max() - P[:, 1].min()))
    for ob in meshes:
        a, b = world_bbox([ob])
        if (b - a).x > 3 * span:
            ob.hide_render = True
    lift = world_bbox([ob for ob in meshes if not ob.hide_render])[1].z + 30

    def material(name, rgb):
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = (*rgb, 1)
        return mat

    magenta = material("stand", (1, 0, 0.85))
    cyan = material("loose", (0, 0.9, 1))
    yellow = material("front", (1, 0.9, 0))
    red = material("spline", (1, 0, 0))
    verts, faces = [], []
    lverts, lfaces = [], []
    fverts, ffaces = [], []
    for st in stands:
        if st.get("structural", 1) < 0.5:
            verts, faces, lverts, lfaces = lverts, lfaces, verts, faces
        sl = st["slices"]
        for a, b in zip(sl, sl[1:]):
            base = len(verts)
            for row in (a, b):
                verts.append((row[1], -row[3], lift))
                verts.append((row[4], -row[6], lift))
            faces.append((base, base + 1, base + 3, base + 2))
            fb = len(fverts)
            for row in (a, b):
                fverts.append((row[1], -row[3], lift + 1))
                fverts.append((row[1] + (row[4] - row[1]) * 0.15, -(row[3] + (row[6] - row[3]) * 0.15), lift + 1))
            ffaces.append((fb, fb + 1, fb + 3, fb + 2))
        if st.get("structural", 1) < 0.5:
            verts, faces, lverts, lfaces = lverts, lfaces, verts, faces
    for name, vs, fs, mat in (("stands", verts, faces, magenta), ("loose", lverts, lfaces, cyan), ("fronts", fverts, ffaces, yellow)):
        if not vs:
            continue
        me = bpy.data.meshes.new(name)
        me.from_pydata(vs, [], fs)
        ob = bpy.data.objects.new(name, me)
        ob.data.materials.append(mat)
        bpy.context.scene.collection.objects.link(ob)
    curve = bpy.data.curves.new("spline", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = max(1.5, span / 700)
    poly = curve.splines.new("POLY")
    poly.points.add(len(P) - 1)
    for p, (x, y) in zip(poly.points, P):
        p.co = (float(x), float(y), lift + 2, 1)
    poly.use_cyclic_u = True
    ob = bpy.data.objects.new("spline", curve)
    ob.data.materials.append(red)
    bpy.context.scene.collection.objects.link(ob)
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = span * 1.12
    cam.location = (float((P[:, 0].max() + P[:, 0].min()) / 2), float((P[:, 1].max() + P[:, 1].min()) / 2), lift + 5000)
    cam.data.clip_end = 1e6
    scene.camera = cam
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "FLAT"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.filepath = target
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
