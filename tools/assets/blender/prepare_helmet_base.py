"""Base de malla de los cascos desde un modelo CC BY 4.0 (ADR-001, RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07,
SRS §3.3/§6/§7.3).

Uso:
  blender -b --python prepare_helmet_base.py -- [--out <carpeta>] [--debug <carpeta>]

Lee data/helmet-base.json (origen, licencia, reglas de piezas, objetivos de LOD, UV) y data/helmet-shells.json
(tamaño de la carcasa de ajuste y `base` de cada época) y deja en <carpeta> (por defecto
tools/assets/.cache/helmet-base/):
  <época>.<lod>.blend   una colección `helmet` con el vacío `helmet` y sus piezas (shell, spoiler, top_vent,
                        chin_spoiler, visor, visor_strip, visor_frame, visor_seal, visor_pivots, tear_off, chin_vents,
                        hans_posts, neck_trim, interior y nape_gurney según la época), listas para que
                        build_helmet.py cambie la imagen de la librea y exporte;
  report.json           piezas clasificadas, ajuste, abertura medida, comparación con la carcasa primitiva y
                        triángulos por época y LOD.
--debug <carpeta> deja además las cuatro vistas de revisión de cada época (lod0) sin librea;
OVERCUT_HELMET_MASK=<fichero.txt> vuelca la máscara de rayos con que se mide la abertura.

Del modelo de origen solo se usa la forma: todas sus texturas (librea, rótulos, número, skyline, franja con texto,
mapas de relieve y de rugosidad) se tiran y cada pieza recibe un material limpio. Las piezas pintadas con la librea
llevan una capa UV nominal (DESIGN-SCHEMA.md): U = u + 0,5 alrededor de la cabeza (0 = frente, + = costado izquierdo),
V = v en altura (0 = borde inferior, 1 = cénit; la textura de helmet_livery.py tiene y = 1 - v), con el borde real de la abertura de la carcasa clavado en el
rectángulo apertureNominal de helmet-shells.json. Determinista: mismas entradas, misma malla.
"""

import hashlib
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(__file__))
from common import log, script_args  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"
D2R = math.pi / 180


# ----------------------------------------------------------------------------------------------- utilidades
def hex_rgba(value, alpha=1.0):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(int(value[1:3], 16)), lin(int(value[3:5], 16)), lin(int(value[5:7], 16)), alpha)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def mesh_from_bm(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    return me


def clear_custom_normals(me):
    for name in ("custom_normal",):
        if name in me.attributes:
            me.attributes.remove(me.attributes[name])
    if getattr(me, "has_custom_normals", False):
        try:
            me.normals_split_custom_set([(0.0, 0.0, 0.0)] * len(me.loops))
        except Exception:  # noqa: BLE001
            pass


def link(ob, collection):
    collection.objects.link(ob)
    return ob


# ----------------------------------------------------------------------------------------------- origen
def import_source(base):
    path = ROOT / base["source"]["cachePath"]
    if not path.exists():
        raise SystemExit(f"falta el modelo de origen {path} (copiarlo ahí; ver docs/manager/helmets/SOURCES.md)")
    digest = sha256(path)
    if digest != base["source"]["sha256"]:
        raise SystemExit(f"el modelo de origen no es el esperado: sha256 {digest}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = {}
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if ob.type != "MESH":
            continue
        key = ob.data.materials[0].name if ob.data.materials else ob.name
        me = ob.data
        me.transform(ob.matrix_world)
        clear_custom_normals(me)
        meshes[key] = me
    # Fuera todo lo importado salvo las mallas (vacíos, objetos, materiales e imágenes del origen).
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)
    return meshes


def loose_parts(key, me):
    """Piezas sueltas de una malla (conectividad por aristas) como bmesh, en orden estable."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    comp = [-1] * len(bm.verts)
    n = 0
    for v in bm.verts:
        if comp[v.index] >= 0:
            continue
        stack = [v]
        comp[v.index] = n
        while stack:
            a = stack.pop()
            for e in a.link_edges:
                b = e.other_vert(a)
                if comp[b.index] < 0:
                    comp[b.index] = n
                    stack.append(b)
        n += 1
    uv_layer = bm.loops.layers.uv.active
    groups = {}
    for f in bm.faces:
        groups.setdefault(comp[f.verts[0].index], []).append(f.index)
    parts = []
    for cid, faces in groups.items():
        sub = bm.copy()
        keep = set(faces)
        bmesh.ops.delete(sub, geom=[f for f in sub.faces if f.index not in keep], context="FACES")
        bmesh.ops.delete(sub, geom=[v for v in sub.verts if not v.link_faces], context="VERTS")
        centre = Vector()
        for v in sub.verts:
            centre += v.co
        centre /= max(1, len(sub.verts))
        uvc = Vector((0.0, 0.0))
        if uv_layer is not None:
            uvl = sub.loops.layers.uv.active
            count = 0
            for f in sub.faces:
                for loop in f.loops:
                    uvc += loop[uvl].uv
                    count += 1
            uvc /= max(1, count)
        parts.append({"mesh": key, "bm": sub, "faces": len(sub.faces), "centre": centre, "uv": uvc})
    bm.free()
    parts.sort(key=lambda p: (-p["faces"], round(p["centre"].x, 4), round(p["centre"].y, 4), round(p["centre"].z, 4)))
    return parts


def matches(rule, part, largest):
    if rule["mesh"] != part["mesh"]:
        return False
    if rule.get("largest"):
        return part is largest
    c = part["centre"]
    if "box" in rule:
        x = abs(c.x) if rule.get("absX") else c.x
        for value, (lo, hi) in zip((x, c.y, c.z), rule["box"]):
            if not lo <= value <= hi:
                return False
    if "uvBox" in rule:
        for value, (lo, hi) in zip((part["uv"].x, part["uv"].y), rule["uvBox"]):
            if not lo <= value <= hi:
                return False
    return True


def classify(base, meshes):
    rules = base["parts"]["rules"]
    found = {i: 0 for i in range(len(rules))}
    objects = {}
    table = []
    for key in sorted(meshes):
        parts = loose_parts(key, meshes[key])
        largest = parts[0] if parts else None
        for part in parts:
            idx = next((i for i, r in enumerate(rules) if matches(r, part, largest)), None)
            role = rules[idx]["role"] if idx is not None else "unclassified"
            obj = rules[idx]["object"] if idx is not None else None
            if idx is not None:
                found[idx] += 1
            c = part["centre"]
            table.append({"mesh": key, "role": role, "object": obj, "faces": part["faces"],
                          "centre": [round(c.x, 3), round(c.y, 3), round(c.z, 3)]})
            if obj:
                material = rules[idx].get("material") or base["objects"][obj]["material"]
                objects.setdefault(obj, []).append((part["bm"], material))
            else:
                part["bm"].free()
    bad = [(r["role"], r["count"], found[i]) for i, r in enumerate(rules) if r["count"] != found[i]]
    unclassified = [t for t in table if t["role"] == "unclassified"]
    if bad or unclassified:
        raise SystemExit(f"clasificación distinta de la esperada: {bad} sin clasificar {unclassified}")
    # Una malla por nodo de salida; ranuras de material: la del nodo y después las de sus reglas.
    out, slots = {}, {}
    for name in sorted(objects):
        own = base["objects"][name]["material"]
        slots[name] = [own] + sorted({m for _b, m in objects[name] if m != own})
        bm = bmesh.new()
        for sub, material in objects[name]:
            index = slots[name].index(material)
            for f in sub.faces:
                f.material_index = index
            me = mesh_from_bm("tmp", sub)
            bm.from_mesh(me)
            bpy.data.meshes.remove(me)
            sub.free()
        out[name] = bm
    return out, table, slots


# ----------------------------------------------------------------------------------------------- ajuste
def fit(base, shells, parts):
    spec = next(s for s in shells["shells"] if s["id"] == base["fit"]["fitShell"])
    size = spec["size"]
    shell = parts["shell"]
    xs = [v.co.x for v in shell.verts]
    half = (max(xs) - min(xs)) / 2
    scale = size["halfWidthM"] / half
    x0 = (max(xs) + min(xs)) / 2
    z_top = max(v.co.z for v in shell.verts)
    z0 = z_top - size["topM"] / scale
    slice_src = base["fit"]["sliceM"] / scale
    rear = min(v.co.y for v in shell.verts if abs(v.co.z - z0) <= slice_src)
    y0 = rear + size["rearM"] / scale
    m = Matrix.Diagonal((scale, scale, scale, 1.0)) @ Matrix.Translation((-x0, -y0, -z0))
    for bm in parts.values():
        bm.transform(m)
    return {"scale": scale, "originSource": [x0, y0, z0], "fitShell": spec["id"]}, m


# ----------------------------------------------------------------------------------------------- UV nominal
def direction(phi, t):
    return Vector((-math.sin(phi) * math.cos(t), math.cos(phi) * math.cos(t), math.sin(t)))


def angles(p):
    phi = math.atan2(-p.x, p.y)
    t = math.atan2(p.z, math.hypot(p.x, p.y))
    return phi, t


class NominalUV:
    """Coordenadas nominales de la librea para cualquier punto del casco (marco de la cabeza, metros).

    Se mide la carcasa con rayos desde el centro de la cabeza: borde inferior t_bot(phi) (el rayo más bajo que la
    toca) y la abertura (el hueco entre la carcasa de arriba y la mentonera). Luego, a trozos:
      v: t_bot(phi) -> 0, borde inferior de la abertura -> vBottom, borde superior -> vTop, cénit -> 1;
      u: nuca -> -0,5, borde derecho de la abertura -> -uHalf, borde izquierdo -> +uHalf, nuca -> +0,5.
    Los bordes de la abertura se toman en el phi (o t) del punto, con el tramo recto acotado a cornerFraction del
    ancho (las esquinas redondeadas usan el valor de ese punto). Solo la abertura queda clavada: más allá de su
    borde, en outside.falloffDeg, el mapa pasa (smoothstep) a meridianos rectos (u solo depende de phi, con el
    medio ancho de la abertura a media altura) y a la banda de v de la carcasa primitiva de ajuste (la franja
    vBottom..vTop a la misma altura z que en helmet_geometry.Shell), para que números y letras de costados y nuca
    salgan rectos y con las proporciones de la primitiva.
    """

    def __init__(self, bm, nominal, cfg, primitive):
        self.tree = BVHTree.FromBMesh(bm)
        self.nominal = nominal
        self.cfg = cfg
        step = cfg["rayStepDeg"] * D2R
        self.tol = cfg["edgeToleranceDeg"] * D2R
        self.phis = [-math.pi + k * step for k in range(int(round(2 * math.pi / step)) + 1)]
        t0, t1 = (x * D2R for x in cfg["rayElevationDeg"])
        self.ts = [t0 + k * step for k in range(int(round((t1 - t0) / step)) + 1)]
        grid = {(i, j): self.hit(phi, t) for i, phi in enumerate(self.phis) for j, t in enumerate(self.ts)}
        # Borde inferior por phi.
        self.t_bot = []
        for i, phi in enumerate(self.phis):
            j = next(j for j in range(len(self.ts)) if grid[(i, j)])
            self.t_bot.append(self.bisect_t(phi, self.ts[j - 1], self.ts[j]) if j > 0 else self.ts[0])
        # Abertura: hueco con carcasa encima y debajo, en la mitad delantera.
        self.ap = {}
        for i, phi in enumerate(self.phis):
            if abs(phi) > math.pi / 2:
                continue
            col = [grid[(i, j)] for j in range(len(self.ts))]
            # Huecos con carcasa encima y debajo; la abertura es el más largo (los agujeros de tornillos y tomas
            # miden un par de grados) y tiene que medir al menos minGapDeg.
            runs, j = [], 0
            while j < len(col):
                if not col[j]:
                    k = j
                    while k < len(col) and not col[k]:
                        k += 1
                    if j > 0 and k < len(col):
                        runs.append((k - j, j, k - 1))
                    j = k
                else:
                    j += 1
            if not runs:
                continue
            length, gap_bot, gap_top = max(runs)
            if length * step < cfg["minGapDeg"] * D2R:
                continue
            t_hi = self.bisect_t(phi, self.ts[gap_top], self.ts[gap_top + 1])
            t_lo = self.bisect_t(phi, self.ts[gap_bot - 1], self.ts[gap_bot])
            self.ap[i] = (t_lo, t_hi)
        if os.environ.get("OVERCUT_HELMET_MASK"):
            with open(os.environ["OVERCUT_HELMET_MASK"], "w", encoding="utf-8") as handle:
                for j in range(len(self.ts) - 1, -1, -4):
                    handle.write(f"{self.ts[j] / D2R:6.1f} " + "".join("#" if grid[(i, j)] else "." for i in range(0, len(self.phis), 3)) + "\n")
        left = [self.phis[i] for i in self.ap if self.phis[i] > 0]
        right = [self.phis[i] for i in self.ap if self.phis[i] < 0]
        self.h_left, self.h_right = max(left), -min(right)
        self.t_top0 = self.aperture_t(0.0)[1]
        self.t_bot0 = self.aperture_t(0.0)[0]
        cf = cfg["cornerFraction"]
        self.hc_left, self.hc_right = self.h_left * cf, self.h_right * cf
        # Lados de la abertura por t, en el tramo recto.
        lo = max(self.aperture_t(self.hc_left)[0], self.aperture_t(-self.hc_right)[0])
        hi = min(self.aperture_t(self.hc_left)[1], self.aperture_t(-self.hc_right)[1])
        self.side_lo, self.side_hi = lo, hi
        n = cfg["sideSamples"]
        self.side_t = [lo + (hi - lo) * k / n for k in range(n + 1)]
        self.side_left = [self.bisect_phi(t, +1) for t in self.side_t]
        self.side_right = [self.bisect_phi(t, -1) for t in self.side_t]
        # Fuera de la abertura: meridianos rectos y banda de la primitiva.
        out = cfg["outside"]
        self.falloff = out["falloffDeg"] * D2R
        self.margin = out["minBottomMarginDeg"] * D2R
        t_mid = (self.side_lo + self.side_hi) / 2
        self.h_const = {1: self.side(t_mid, 1), -1: self.side(t_mid, -1)}
        self.h_edge = {1: self.h_left, -1: self.h_right}
        self.primitive = primitive
        self.z_aperture = self.aperture_heights()
        band = [self.band_target(i, phi, grid) for i, phi in enumerate(self.phis)]
        self.band_lo, self.band_hi = [b[0] for b in band], [b[1] for b in band]
        # Meridianos rectos con la métrica de la primitiva: fuera de la abertura, u proporcional a la longitud de
        # arco de la sección horizontal de la carcasa a media banda (la u de la primitiva es su ángulo paramétrico,
        # casi proporcional al arco), no al ángulo de los rayos.
        t_ref = sum(self._interp_phi(self.band_lo, sg * math.pi / 2) + self._interp_phi(self.band_hi, sg * math.pi / 2)
                    for sg in (1, -1)) / 4
        self.crown_ref = sum(self._interp_phi(self.band_hi, sg * math.pi / 2) for sg in (1, -1)) / 2
        self.arc_step = step
        self.arc = {}
        for sg in (1, -1):
            table, last, total = [], None, 0.0
            for k in range(int(round(math.pi / step)) + 1):
                q, _n = surface_point(self.tree, sg * k * step, t_ref)
                if q is not None:
                    total += (q - last).length if last is not None else 0.0
                    last = q
                table.append(total)
            self.arc[sg] = table

    def aperture_heights(self):
        """Altura z de los bordes inferior y superior de la abertura, media de los dos lados a
        outside.aperturePhiFraction de su medio ancho (tramo recto, lejos de las esquinas)."""
        frac, eps = self.cfg["outside"]["aperturePhiFraction"], self.cfg["outside"]["edgeProbeDeg"] * D2R
        lo, hi = [], []
        for phi in (frac * self.h_left, -frac * self.h_right):
            t_lo, t_hi = self.aperture_t(phi)
            p_lo, _n = surface_point(self.tree, phi, t_lo - eps)
            p_hi, _n = surface_point(self.tree, phi, t_hi + eps)
            lo.append(p_lo.z)
            hi.append(p_hi.z)
        return sum(lo) / len(lo), sum(hi) / len(hi)

    def band_target(self, i, phi, grid):
        """Elevaciones de la carcasa en este phi con la altura z de v = vBottom y v = vTop fuera de la abertura.

        outside.bandFrom = "aperture": planos horizontales a la altura de los bordes inferior y superior de la
        abertura (lo que se ve en una foto de perfil: una franja a la altura de la visera sigue a esa altura hasta
        la nuca); "primitive": la altura de la carcasa primitiva de ajuste (helmet_geometry.Shell), que dejaba la
        banda de costados y nuca unos 30 mm por encima de la abertura (todo lo de los costados salía alto).
        bandScale escala el alto de la banda alrededor de su centro."""
        if self.cfg["outside"]["bandFrom"] == "aperture":
            z_lo, z_hi = self.z_aperture
        else:
            prim = self.primitive
            z_lo = prim.point(phi, prim.theta_of(phi, prim.s_bot)).z
            z_hi = prim.point(phi, prim.theta_of(phi, prim.s_top)).z
        z_mid, k = (z_lo + z_hi) / 2, self.cfg["outside"]["bandScale"]
        z_lo, z_hi = z_mid + (z_lo - z_mid) * k, z_mid + (z_hi - z_mid) * k
        samples = []
        for j, t in enumerate(self.ts):
            if grid[(i, j)] and t > self.t_bot[i]:
                p, _n = surface_point(self.tree, phi, t)
                if p is not None:
                    samples.append((t, p.z))

        def at(z):
            for (ta, za), (tb, zb) in zip(samples, samples[1:]):
                if za <= z <= zb and zb > za:
                    return ta + (tb - ta) * (z - za) / (zb - za)
            return samples[0][0] if z < samples[0][1] else samples[-1][0]
        return at(z_lo), at(z_hi)

    # -- rayos -----------------------------------------------------------------------------------
    def hit(self, phi, t):
        loc, _n, _i, _d = self.tree.ray_cast(Vector((0, 0, 0)), direction(phi, t), 1.0)
        return loc is not None

    def bisect_t(self, phi, a, b):
        """Borde carcasa/hueco en t entre a y b (uno toca la carcasa y el otro no)."""
        lo, hi = a, b
        miss_at_lo = not self.hit(phi, lo)
        while hi - lo > self.tol:
            mid = (lo + hi) / 2
            if (not self.hit(phi, mid)) == miss_at_lo:
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2

    def bisect_phi(self, t, sign):
        lo, hi = 0.0, sign * math.pi / 2
        # lo: dentro del hueco; hi: sobre la carcasa.
        while abs(hi - lo) > self.tol:
            mid = (lo + hi) / 2
            if self.hit(mid, t):
                hi = mid
            else:
                lo = mid
        return abs((lo + hi) / 2)

    # -- bordes ----------------------------------------------------------------------------------
    def _interp_phi(self, table, phi):
        step = self.phis[1] - self.phis[0]
        f = (phi + math.pi) / step
        i = min(max(int(math.floor(f)), 0), len(self.phis) - 2)
        w = f - i
        return table[i] * (1 - w) + table[i + 1] * w

    def bottom(self, phi):
        return self._interp_phi(self.t_bot, phi)

    def aperture_t(self, phi):
        step = self.phis[1] - self.phis[0]
        f = (phi + math.pi) / step
        i = int(math.floor(f))
        w = f - i
        a, b = self.ap.get(i), self.ap.get(i + 1)
        if a and b:
            return (a[0] * (1 - w) + b[0] * w, a[1] * (1 - w) + b[1] * w)
        return a or b

    def side(self, t, sign):
        t = min(max(t, self.side_lo), self.side_hi)
        table = self.side_left if sign > 0 else self.side_right
        f = (t - self.side_lo) / (self.side_hi - self.side_lo) * (len(table) - 1)
        i = min(max(int(math.floor(f)), 0), len(table) - 2)
        w = f - i
        return table[i] * (1 - w) + table[i + 1] * w

    # -- mapa ------------------------------------------------------------------------------------
    def arc_at(self, sign, a):
        table = self.arc[sign]
        f = a / self.arc_step
        i = min(max(int(math.floor(f)), 0), len(table) - 2)
        w = f - i
        return table[i] * (1 - w) + table[i + 1] * w

    def outside_weight(self, phi):
        """0 dentro de la abertura (y hasta su borde más ancho), 1 a falloffDeg más allá."""
        e = self.h_edge[1 if phi >= 0 else -1]
        return smoothstep(e, e + self.falloff, abs(phi))

    def uv(self, p):
        nom = self.nominal
        phi, t = angles(p)
        w = self.outside_weight(phi)
        pc = min(max(phi, -self.hc_right), self.hc_left)
        e_lo, e_hi = self.aperture_t(pc)
        g_lo, g_hi = self._interp_phi(self.band_lo, phi), self._interp_phi(self.band_hi, phi)
        a_lo, a_hi = e_lo + (g_lo - e_lo) * w, e_hi + (g_hi - e_hi) * w
        tb = min(self.bottom(phi), a_lo - self.margin)
        top = math.pi / 2
        if t <= a_lo:
            v = nom["vBottom"] * (t - tb) / (a_lo - tb)
        elif t <= a_hi:
            v = nom["vBottom"] + (nom["vTop"] - nom["vBottom"]) * (t - a_lo) / (a_hi - a_lo)
        crown = 0.0
        if t > a_hi:
            # Hacia el cénit, las líneas de v pasan a ser círculos (elevación constante desde la banda de los
            # costados) y la u, ángulo uniforme: el casquete no hereda la forma de la abertura.
            f = (t - a_hi) / (top - a_hi)
            f_ref = max(0.0, (t - self.crown_ref) / (top - self.crown_ref))
            crown = smoothstep(0.0, self.cfg["crown"]["blendSpan"], f)
            v = nom["vTop"] + (1 - nom["vTop"]) * (f + (f_ref - f) * crown)
        sign = 1 if phi >= 0 else -1
        a = abs(phi)
        uh = nom["uHalf"]

        h = self.side(t, sign)
        u = a / h * uh if a <= h else uh + (a - h) / (math.pi - h) * (0.5 - uh)
        if w > 0:
            hc = self.h_const[sign]
            s_h, s_a, s_end = self.arc_at(sign, hc), self.arc_at(sign, a), self.arc[sign][-1]
            u_const = a / hc * uh if a <= hc else uh + (s_a - s_h) / (s_end - s_h) * (0.5 - uh)
            u += (u_const - u) * w
        u += (a / math.pi * 0.5 - u) * crown
        lo, hi = self.cfg["vClamp"]
        return sign * u, min(max(v, lo), hi), t

    def report(self):
        return {"halfWidthDeg": [round(self.h_right / D2R, 2), round(self.h_left / D2R, 2)],
                "apertureZM": [round(z, 4) for z in self.z_aperture],
                "centreDeg": [round(self.t_bot0 / D2R, 2), round(self.t_top0 / D2R, 2)],
                "sideSpanDeg": [round(self.side_lo / D2R, 2), round(self.side_hi / D2R, 2)],
                "bottomDeg": {"front": round(self.bottom(0) / D2R, 2), "side": round(self.bottom(math.pi / 2) / D2R, 2),
                              "rear": round(self.bottom(math.pi) / D2R, 2)}}


def assign_uv(me, mapper, cfg, positions=None, part=False):
    """Capa UV nominal por esquina de cara: u continua dentro de cada cara (costura de la nuca) y casquete polar.

    positions: posición de cada vértice en la base de 2019 (antes de los cambios de la época), para que la librea
    acompañe a la carcasa cuando la época mueve la abertura o aplana una pieza.
    part: pieza sobre la carcasa (alerón, tomas, mentonera, labio): sus caras de canto (normal a más de
    flankMaxDeg de la radial) toman entera la UV del punto de la carcasa más cercano a su centro, un color liso en
    vez de la librea estirada en rayas."""
    layer = me.uv_layers.new(name=cfg["layer"]) if cfg["layer"] not in me.uv_layers else me.uv_layers[cfg["layer"]]
    me.uv_layers.active = layer
    pos = [positions[v.index] if positions else v.co.copy() for v in me.vertices]
    cache = {i: mapper.uv(co) for i, co in enumerate(pos)}
    cap = cfg["polarCapDeg"] * D2R
    flank = math.cos(cfg["flankMaxDeg"] * D2R)
    for poly in me.polygons:
        if part:
            ring = [pos[me.loops[li].vertex_index] for li in poly.loop_indices]
            centre = sum(ring, Vector()) / len(ring)
            normal = Vector()
            for a, b in zip(ring, ring[1:] + ring[:1]):
                normal += a.cross(b)
            if normal.length > 0 and centre.length > 0 and abs(normal.normalized().dot(centre.normalized())) < flank:
                near, _n, _i, _d = mapper.tree.find_nearest(centre)
                u, v, _t = mapper.uv(near if near is not None else centre)
                for li in poly.loop_indices:
                    layer.data[li].uv = (u + 0.5, v)
                continue
        corners = [cache[me.loops[li].vertex_index] for li in poly.loop_indices]
        ref = next((c[0] for c in corners if c[2] < cap), corners[0][0])
        us = [c[0] + round(ref - c[0]) for c in corners]
        free = [u for u, c in zip(us, corners) if c[2] < cap]
        mean = sum(free) / len(free) if free else ref
        for k, li in enumerate(poly.loop_indices):
            u = mean if len(free) < len(corners) else us[k]
            layer.data[li].uv = (u + 0.5, corners[k][1])


# ----------------------------------------------------------------------------------------------- materiales
def make_materials(base, livery):
    names = base["materials"]["names"]
    parts = livery["parts"]

    def principled(slot, colour, roughness, alpha=1.0):
        mat = bpy.data.materials.new(names[slot])
        mat["overcutSlot"] = names[slot]
        # Opacos con una sola cara (glTF doubleSided = false); visera, franja y lengüeta, a dos caras.
        mat.use_backface_culling = slot in base["materials"]["cullBackfaces"]
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = hex_rgba(colour)
        bsdf.inputs["Roughness"].default_value = roughness
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "surface_render_method"):
                mat.surface_render_method = "BLENDED"
        return mat

    cfg = base["materials"]
    tint = livery["visorTints"]["clear"]
    mats = {
        "livery": principled("livery", cfg["placeholderLivery"], cfg["placeholderRoughness"]),
        "visor": principled("visor", tint["color"], tint["roughness"], tint["alpha"]),
        "visor_strip": principled("visor_strip", parts["visorStripDefault"], cfg["visorStripRoughness"]),
        "trim": principled("trim", parts["trim"], cfg["trimRoughness"]),
        "interior": principled("interior", parts["interior"], cfg["interiorRoughness"]),
        "tearoff": principled("tearoff", cfg["tearoff"]["color"], cfg["tearoff"]["roughness"], cfg["tearoff"]["alpha"]),
    }
    tree = mats["livery"].node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.name = "livery"
    tex.interpolation = "Linear"
    tex.extension = "REPEAT"
    img = bpy.data.images.new("livery", 4, 4)
    img.generated_color = hex_rgba(cfg["placeholderLivery"])
    tex.image = img
    tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
    return mats


# ----------------------------------------------------------------------------------------------- LOD
def fill_small_holes(bm, max_edges):
    """Tapa los agujeros de tornillos de la carcasa (contornos de hasta max_edges aristas) para las épocas que
    quitan la pieza atornillada; la abertura, el borde inferior y las tomas grandes no se tocan."""
    edges = [e for e in bm.edges if e.is_boundary]
    seen, loops = set(), []
    for e in edges:
        if e in seen:
            continue
        loop, stack = [], [e]
        seen.add(e)
        while stack:
            a = stack.pop()
            loop.append(a)
            for v in a.verts:
                for b in v.link_edges:
                    if b.is_boundary and b not in seen:
                        seen.add(b)
                        stack.append(b)
        loops.append(loop)
    small = [e for loop in loops if len(loop) <= max_edges for e in loop]
    if small:
        bmesh.ops.holes_fill(bm, edges=small, sides=max_edges)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    return sum(1 for loop in loops if len(loop) <= max_edges)


def finish_bm(bm, smooth_deg):
    """Triángulos limpios, sombreado suave con aristas vivas por ángulo y sin capas del origen."""
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    for layer in list(bm.loops.layers.color.values()):
        bm.loops.layers.color.remove(layer)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.normal_update()
    limit = smooth_deg * D2R
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > limit)
    return bm


def bm_tris(bm):
    return sum(len(f.verts) - 2 for f in bm.faces)


def decimate(bm, target, coll):
    """Decimate (colapsar, simétrico en X) hasta `target` triángulos."""
    count = bm_tris(bm)
    if not target or count <= target:
        return bm.copy()
    me = mesh_from_bm("__decimate", bm)
    ob = link(bpy.data.objects.new("__decimate", me), coll)
    mod = ob.modifiers.new("decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = target / count
    mod.use_collapse_triangulate = True
    mod.use_symmetry = True
    mod.symmetry_axis = "X"
    dg = bpy.context.evaluated_depsgraph_get()
    out_me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    out = bmesh.new()
    out.from_mesh(out_me)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(out_me)
    return out


# ----------------------------------------------------------------------------------------------- épocas
def smoothstep(a, b, x):
    if b == a:
        return 1.0 if x >= b else 0.0
    k = min(max((x - a) / (b - a), 0.0), 1.0)
    return k * k * (3 - 2 * k)


def flatten_towards(bm, tree, k):
    """Baja la altura de una pieza sobre la carcasa (punto más cercano) por k; la huella no cambia."""
    for v in bm.verts:
        near, _n, _i, _d = tree.find_nearest(v.co)
        if near is not None:
            v.co = near + (v.co - near) * k


def shift_aperture(bms, mapper, deg, cfg):
    """Sube el borde superior de la abertura `deg` grados (épocas anteriores a la 8860) con caída suave."""
    dt = deg * D2R
    up = cfg["aboveFalloffDeg"] * D2R
    side = cfg["sideFalloffDeg"] * D2R
    for bm in bms:
        for v in bm.verts:
            phi, t = angles(v.co)
            h = mapper.h_left if phi >= 0 else mapper.h_right
            w = 1.0 - smoothstep(h, h + side, abs(phi))
            if w <= 0:
                continue
            lo, hi = mapper.aperture_t(min(max(phi, -mapper.hc_right), mapper.hc_left))
            g = 1.0 - smoothstep(hi, hi + up, t) if t >= hi else smoothstep(lo, hi, t)
            if g <= 0:
                continue
            r = v.co.length
            v.co = direction(phi, t + dt * w * g) * r


def surface_point(tree, phi, t):
    d = direction(phi, t)
    loc, n, _i, _d = tree.ray_cast(Vector((0, 0, 0)), d, 1.0)
    if loc is None:
        return None, None
    n = Vector(n)
    if n.dot(d) < 0:
        n = -n
    return Vector(loc), n


def build_lip(mapper, spec, shape, segments):
    """Labio (gurney) en la nuca sobre la carcasa: perfil triangular como helmet_geometry.build_spoiler; caras con
    la normal hacia fuera (de la cabeza)."""
    bm = bmesh.new()
    hs = spec["halfSpanDeg"] * D2R
    rows = []
    for k in range(segments + 1):
        f = -1 + 2 * k / segments
        phi = math.pi + f * hs
        phi = phi - 2 * math.pi if phi > math.pi else phi
        taper = math.sin(math.pi * k / segments) ** shape["taperExponent"]
        th1 = (spec["thetaDeg"] + spec.get("sweepDeg", 0) * f * f) * D2R
        th2 = th1 + spec["chordDeg"] * D2R
        p1, _n1 = surface_point(mapper.tree, phi, math.pi / 2 - th1)
        p2, n2 = surface_point(mapper.tree, phi, math.pi / 2 - th2)
        p3, _n3 = surface_point(mapper.tree, phi, math.pi / 2 - th2 - shape["lowerChordDeg"] * D2R)
        if p1 is None or p2 is None or p3 is None:
            continue
        sink = -shape["sinkM"]
        rows.append([bm.verts.new(p1 + p1.normalized() * sink),
                     bm.verts.new(p2 + n2 * (spec["heightM"] * taper + shape["liftM"])),
                     bm.verts.new(p3 + p3.normalized() * sink)])
    for a, b in zip(rows, rows[1:]):
        bm.faces.new([a[1], b[1], b[0], a[0]])
        bm.faces.new([a[2], b[2], b[1], a[1]])
    return bm


def visor_strip(visor, mapper, shift_deg, visible, cfg):
    """Franja de la visera: de su borde superior hasta `visible` metros por debajo del borde superior de la abertura
    (la parte que se ve delante del hueco; en un casco real el resto de la franja, hasta su alto total
    visor.stripHeightM, queda sobre la carcasa que la visera solapa), dentro de |phi| <= halfSpanDeg.
    shift_deg: lo que la época sube el borde superior de la abertura (base.apertureTopShiftDeg)."""
    half_span, offset, samples = cfg["halfSpanDeg"] * D2R, cfg["offsetM"], cfg["edgeSamples"]
    bm = visor.copy()
    shift = shift_deg * D2R

    def aperture_top(phi):
        pc = min(max(phi, -mapper.hc_right), mapper.hc_left)
        return mapper.aperture_t(pc)[1] + shift
    # Borde superior por phi a partir de las aristas de contorno (densas aunque la malla esté reducida).
    step = cfg["edgeBinDeg"] * D2R
    bins = {}
    for e in bm.edges:
        if not e.is_boundary:
            continue
        a, b = e.verts[0].co, e.verts[1].co
        for k in range(samples + 1):
            phi, t = angles(a.lerp(b, k / samples))
            i = int(round(phi / step))
            bins[i] = max(bins.get(i, -math.pi), t)
    keys = sorted(bins)

    def top(phi):
        f = phi / step
        i = int(math.floor(f))
        lo = max((k for k in keys if k <= i), default=keys[0])
        hi = min((k for k in keys if k > i), default=keys[-1])
        if hi == lo:
            return bins[lo]
        w = (f - lo) / (hi - lo)
        return bins[lo] * (1 - w) + bins[hi] * w

    shape = bm.verts.layers.shape.new("real")
    for v in bm.verts:
        phi, t = angles(v.co)
        # Profundidad bajo el borde superior de la abertura (o de la visera, si queda por debajo); negativa en la
        # parte de la visera que solapa la carcasa, que también lleva franja.
        depth = (min(top(phi), aperture_top(phi)) - t) * v.co.length
        v[shape] = v.co.copy()
        v.co = Vector((phi, depth, 0.0))
    for co, no in (((0, visible, 0), (0, 1, 0)), ((half_span, 0, 0), (1, 0, 0)), ((-half_span, 0, 0), (-1, 0, 0))):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
    for v in bm.verts:
        p = Vector(v[shape])
        v.co = p + p.normalized() * offset
    bm.verts.layers.shape.remove(shape)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    return bm


def tear_off(visor, mapper, spec):
    """Lengüeta de las láminas tear-off en la esquina inferior izquierda de la visera."""
    phi = mapper.h_left * spec["phiFraction"]
    near = [v for v in visor.verts if abs(angles(v.co)[0] - phi) < spec["searchDeg"] * D2R]
    if not near:
        return None
    low = min(near, key=lambda v: angles(v.co)[1])
    t = angles(low.co)[1] + spec["aboveBottomDeg"] * D2R
    tree = BVHTree.FromBMesh(visor)
    p, n = surface_point(tree, phi, t)
    if p is None:
        return None
    sx, sy, sz = spec["sizeM"]
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    side = Vector((0, 0, 1)).cross(n).normalized()
    up = n.cross(side).normalized()
    m = Matrix((side * sx, up * sy, n * sz)).transposed().to_4x4()
    m.translation = p + n * (sz / 2 + spec["liftM"])
    bm.transform(m)
    return bm


# ----------------------------------------------------------------------------------------------- main
def measure_source_strip(base, bm, m):
    """Franja de la visera del origen (solo para el informe: ancho angular y alto)."""
    box = base["visorStrip"]["sourceUvBox"]
    uvl = bm.loops.layers.uv.active
    phis, zs = [], []
    for f in bm.faces:
        uv = Vector((0.0, 0.0))
        for loop in f.loops:
            uv += loop[uvl].uv
        uv /= len(f.loops)
        if box[0][0] <= uv.x <= box[0][1] and box[1][0] <= uv.y <= box[1][1]:
            for v in f.verts:
                p = m @ v.co
                phis.append(angles(p)[0])
                zs.append(p.z)
    if not phis:
        return None
    return {"halfSpanDeg": round(max(abs(min(phis)), max(phis)) / D2R, 2), "heightM": round(max(zs) - min(zs), 4)}


def compare_with_primitive(parts, shells, shell_id):
    """Medidas de la base frente a la carcasa primitiva de la misma época (helmet_geometry.Shell) y holgura de la
    cabeza del piloto genérico (driver.radii.headM) dentro del interior: el head_socket del cuerpo sigue valiendo."""
    from helmet_geometry import Shell  # noqa: E402
    spec = next(s for s in shells["shells"] if s["id"] == shell_id)
    prim = Shell(spec, shells["geometry"])
    shell = parts["shell"]

    def extent(axis, sign, band=None):
        vals = [v.co[axis] for v in shell.verts if band is None or abs(v.co.z) <= band]
        return round(max(vals) if sign > 0 else min(vals), 4)

    head = shells["driver"]["radii"]["headM"]
    inner = min(v.co.length for v in parts["interior"].verts)
    return {
        "base": {"topM": extent(2, 1), "halfWidthM": extent(0, 1), "rearM": -extent(1, -1, 0.01),
                 "bottomM": extent(2, -1), "frontM": extent(1, 1)},
        "primitive": {"topM": round(prim.point(0.0, 0.0).z, 4), "halfWidthM": round(-prim.point(math.pi / 2, math.pi / 2).x, 4),
                      "rearM": round(-prim.point(math.pi, math.pi / 2).y, 4),
                      "bottomM": round(min(prim.point(p, prim.theta_bottom(p)).z for p in (0.0, math.pi / 2, math.pi)), 4),
                      "frontM": round(prim.point(0.0, prim.theta_bottom(0.0)).y, 4)},
        "interiorMinRadiusM": round(inner, 4), "headRadiusM": head,
    }


def check_uv(mapper, cfg, metric):
    """Comprobación numérica de la UV fuera de la abertura (uv.check): a lo largo de un meridiano (phi fijo) la u no
    se desvía entre v = vBottom y v = vTop (trazos verticales rectos); la banda vBottom..vTop se compara con la de la
    primitiva (bandRatio; solo cuenta con bandFrom = primitive) y la proporción de un glifo con la que supone
    helmet_livery.py (metric de helmet-livery.json: metros por unidad de u / metros por unidad de v = uToV · circ(v)),
    dentro de aspectRatio: así letras, números y estrellas no salen estirados."""
    nom, prim, chk = mapper.nominal, mapper.primitive, cfg["check"]
    table = metric["circumference"]

    def circ(v):
        f = v * (len(table) - 1)
        i = min(int(f), len(table) - 2)
        return table[i] + (table[i + 1] - table[i]) * (f - i)
    step = chk["stepDeg"] * D2R
    rows = []
    for deg in chk["meridiansDeg"]:
        for sign in (1, -1):
            phi = sign * deg * D2R
            pts = []
            t = mapper.bottom(phi) + step
            while t < math.pi / 2 - step:
                p, _n = surface_point(mapper.tree, phi, t)
                if p is not None:
                    u, v, _t = mapper.uv(p)
                    pts.append((v, u, p))
                t += step
            pts.sort(key=lambda x: x[0])

            def at(v0):
                for (va, ua, pa), (vb, ub, pb) in zip(pts, pts[1:]):
                    if va <= v0 <= vb and vb > va:
                        k = (v0 - va) / (vb - va)
                        return ua + (ub - ua) * k, pa.lerp(pb, k)
                raise SystemExit(f"check_uv: v {v0} fuera del meridiano {deg}")
            band = [x for x in pts if nom["vBottom"] <= x[0] <= nom["vTop"]]
            u_lo, p_lo = at(nom["vBottom"])
            u_hi, p_hi = at(nom["vTop"])
            us = [x[1] for x in band] + [u_lo, u_hi]
            chain = [p_lo] + [x[2] for x in band] + [p_hi]
            glb_v = sum((b - a).length for a, b in zip(chain, chain[1:]))
            th_lo, th_hi = prim.theta_of(phi, prim.s_bot), prim.theta_of(phi, prim.s_top)
            prim_v = sum((prim.point(phi, th_lo + (th_hi - th_lo) * (k + 1) / 64) - prim.point(phi, th_lo + (th_hi - th_lo) * k / 64)).length
                         for k in range(64))
            # Metros por unidad de u a media banda.
            d = chk["stepDeg"] * D2R
            t_mid = angles(at((nom["vBottom"] + nom["vTop"]) / 2)[1])[1]
            pa, _ = surface_point(mapper.tree, phi - d, t_mid)
            pb, _ = surface_point(mapper.tree, phi + d, t_mid)
            glb_u = (pb - pa).length / abs(mapper.uv(pb)[0] - mapper.uv(pa)[0])
            th_mid = (th_lo + th_hi) / 2
            prim_u = (prim.point(phi + d, th_mid) - prim.point(phi - d, th_mid)).length / abs(prim.u_nominal(phi + d) - prim.u_nominal(phi - d))
            v_mid = (nom["vBottom"] + nom["vTop"]) / 2
            per_v = glb_v / (nom["vTop"] - nom["vBottom"])
            row = {"phiDeg": sign * deg, "uDrift": round(max(us) - min(us), 5), "bandM": round(glb_v, 4),
                   "primitiveBandM": round(prim_v, 4), "bandRatio": round(glb_v / prim_v, 3),
                   "widthRatio": round(glb_u / prim_u, 3),
                   "primitiveAspectRatio": round((glb_u / glb_v) / (prim_u / prim_v), 3),
                   "aspectRatio": round((glb_u / per_v) / (metric["uToV"] * circ(v_mid)), 3)}
            band_ok = cfg["outside"]["bandFrom"] == "aperture" or chk["bandRatio"][0] <= row["bandRatio"] <= chk["bandRatio"][1]
            row["ok"] = (row["uDrift"] <= chk["maxUDrift"] and band_ok
                         and chk["aspectRatio"][0] <= row["aspectRatio"] <= chk["aspectRatio"][1])
            rows.append(row)
    return rows


def outward_fraction(bm):
    bm.normal_update()
    faces = [f for f in bm.faces if f.calc_area() > 0]
    return round(sum(1 for f in faces if f.normal.dot(f.calc_center_median()) > 0) / max(1, len(faces)), 3)


def era_parts(bms, spec, lod, mapper, base, smooth):
    """Piezas de una época (helmet-shells.json shells[].base): quita, aplana o añade, y ajusta la abertura."""
    era = spec["base"]
    for obj, key in (("spoiler", "spoiler"), ("top_vent", "topVent"), ("chin_spoiler", "chinSpoiler")):
        choice = era[key]
        if choice is None or choice["mode"] != "source":
            if obj in bms:
                bms.pop(obj).free()
        elif choice.get("heightScale", 1.0) != 1.0:
            flatten_towards(bms[obj], mapper.tree, choice["heightScale"])
    if not era["hansPosts"]:
        bms.pop("hans_posts").free()
    if era["spoiler"] is not None and era["spoiler"]["mode"] == "lip":
        bms["nape_gurney"] = finish_bm(build_lip(mapper, spec["spoiler"], base["generated"]["napeLip"], lod["partSegments"]), smooth)
    if era["apertureTopShiftDeg"]:
        shift_aperture(bms.values(), mapper, era["apertureTopShiftDeg"], base["apertureShift"])
    bms["visor_strip"] = finish_bm(visor_strip(bms["visor"], mapper, era["apertureTopShiftDeg"], spec["visor"]["stripVisibleM"],
                                               base["visorStrip"]), smooth)
    if spec["visor"]["tearOffTab"]:
        tab = tear_off(bms["visor"], mapper, base["tearOff"])
        if tab is not None:
            bms["tear_off"] = finish_bm(tab, smooth)
    return bms


def main():
    args = script_args()
    # Rutas relativas, respecto a la raíz del repo (Blender no arranca en ella).
    out_dir = ROOT / (args[args.index("--out") + 1] if "--out" in args else "tools/assets/.cache/helmet-base")
    debug = str(ROOT / args[args.index("--debug") + 1]) if "--debug" in args else None
    out_dir.mkdir(parents=True, exist_ok=True)
    base = json.loads((DATA / "helmet-base.json").read_text(encoding="utf-8"))
    shells = json.loads((DATA / "helmet-shells.json").read_text(encoding="utf-8"))
    livery = json.loads((DATA / "helmet-livery.json").read_text(encoding="utf-8"))
    geometry = shells["geometry"]

    meshes = import_source(base)
    parts, table, slots = classify(base, meshes)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    visor_src = parts["visor"].copy()
    fitted, m = fit(base, shells, parts)
    fitted["sourceStrip"] = measure_source_strip(base, visor_src, m)
    visor_src.free()
    log("ajuste", fitted)

    fitted["holesFilled"] = fill_small_holes(parts["shell"], base["shell"]["fillHolesMaxEdges"])
    from helmet_geometry import Shell  # noqa: E402
    fit_spec = next(s for s in shells["shells"] if s["id"] == base["fit"]["fitShell"])
    mapper = NominalUV(parts["shell"], geometry["apertureNominal"], base["uv"], Shell(fit_spec, geometry))
    fitted["aperture"] = mapper.report()
    fitted["uvCheck"] = check_uv(mapper, base["uv"], livery["metric"])
    log("uv", fitted["uvCheck"])
    if not all(row["ok"] for row in fitted["uvCheck"]):
        raise SystemExit(f"la UV no pasa uv.check: {fitted['uvCheck']}")
    fitted["compare"] = compare_with_primitive(parts, shells, base["fit"]["fitShell"])
    log("abertura", fitted["aperture"])

    scene = bpy.context.scene
    work = bpy.data.collections.new("work")
    scene.collection.children.link(work)
    mats = make_materials(base, livery)
    smooth = base["shading"]["smoothAngleDeg"]

    # 1. Mallas por LOD (sin capas del origen; la UV nominal se pone al final, sobre la posición de partida).
    lods = {}
    for lod in geometry["lods"]:
        lods[lod["name"]] = {}
        for obj, spec in base["objects"].items():
            if obj == "$comment" or obj not in parts:
                continue
            target = spec["lod"][lod["name"]]
            if target:
                bm = decimate(parts[obj], target, work)
                if obj == "shell":
                    # El colapso simétrico puede abrir grietas en el plano X = 0 (cénit, nuca): se tapan.
                    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=base["shell"]["weldM"])
                    fill_small_holes(bm, base["shell"]["fillHolesMaxEdges"])
                lods[lod["name"]][obj] = finish_bm(bm, smooth)

    # 2. Una base por época y LOD.
    report = {"fit": fitted, "parts": table, "variants": {}}
    if debug:
        os.makedirs(debug, exist_ok=True)
        from review_helmet_base import render_views, setup_studio  # noqa: E402
        setup_studio(scene, 512)
    for spec in shells["shells"]:
        for lod in geometry["lods"]:
            name = lod["name"]
            bms = {obj: bm.copy() for obj, bm in lods[name].items()}
            # La UV nominal se calcula antes de mover la abertura: la librea acompaña a la carcasa.
            uv_ref = {obj: bm.copy() for obj, bm in bms.items() if base["objects"][obj].get("livery")}
            bms = era_parts(bms, spec, lod, mapper, base, smooth)
            coll = bpy.data.collections.new("helmet")
            scene.collection.children.link(coll)
            root = link(bpy.data.objects.new("helmet", None), coll)
            root["overcutShell"] = spec["id"]
            root["overcutLod"] = name
            root["overcutBase"] = base["source"]["attribution"]
            tri_count, outward = 0, {}
            for obj in sorted(bms):
                bm = bms[obj]
                spec_obj = base["objects"].get(obj) or base["generated"][obj]
                me = mesh_from_bm(obj, bm)
                ob = link(bpy.data.objects.new(obj, me), coll)
                ob.parent = root
                for slot in slots.get(obj, [spec_obj["material"]]):
                    me.materials.append(mats[slot])
                if spec_obj.get("livery"):
                    ref = uv_ref.get(obj)
                    part = obj != "shell"
                    if ref is not None and len(ref.verts) == len(bm.verts):
                        assign_uv(me, mapper, base["uv"], [v.co.copy() for v in ref.verts], part)
                    else:
                        assign_uv(me, mapper, base["uv"], part=part)
                outward[obj] = outward_fraction(bm)
                bm.free()
                ob["overcutRole"] = obj
                ob["overcutLivery"] = bool(spec_obj.get("livery"))
                tri_count += tris(ob)
            for ref in uv_ref.values():
                ref.free()
            report["variants"][f"{spec['id']}.{name}"] = {
                "triangles": tri_count, "objects": {ob.name: tris(ob) for ob in coll.objects if ob.type == "MESH"},
                "outwardFaces": outward}
            if debug and name == "lod0":
                render_views(scene, os.path.join(debug, f"base-{spec['id']}"))
            path = out_dir / f"{spec['id']}.{name}.blend"
            bpy.data.libraries.write(str(path), {coll}, fake_user=True)
            log("base", path.name, tri_count)
            for ob in list(coll.objects):
                data = ob.data
                bpy.data.objects.remove(ob)
                if data is not None and data.users == 0:
                    bpy.data.meshes.remove(data)
            bpy.data.collections.remove(coll)
    with open(out_dir / "report.json", "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=1)


if __name__ == "__main__":
    main()
