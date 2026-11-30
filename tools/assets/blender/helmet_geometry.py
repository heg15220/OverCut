"""Geometría propia del casco por época (build_helmet.py, RF-3D-02, RF-3D-05, RNF-07, SRS §6).

Todo sale de data/helmet-shells.json: una superficie paramétrica (phi alrededor, theta desde el cénit) con la
abertura de la visera alineada con filas y columnas de la malla, y piezas aparte (mentonera, visera, franja de la
visera, junta y canto, interior, alerón, toma superior, labio de la mentonera, postes HANS). Marco de Blender:
Y adelante, Z arriba, +X a la derecha del piloto; origen en el centro de la cabeza.

Las UV de la librea son las coordenadas nominales de docs/manager/helmets/DESIGN-SCHEMA.md (textura de
helmet_livery.py): U = u + 0,5 (frente en el centro, +u = costado izquierdo), V = v. La abertura de cada época
cae siempre en |u| <= uHalf y v en [vBottom, vTop], así la misma textura vale para todas las carcasas.
"""

import math

import bpy
from mathutils import Vector

D2R = math.pi / 180


def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


class Shell:
    def __init__(self, spec, geometry):
        self.spec = spec
        self.size = spec["size"]
        self.bottom = spec["bottomDeg"]
        self.nominal = geometry["apertureNominal"]
        self.thickness = geometry["shellThicknessM"]
        ap = spec["aperture"]
        self.h = ap["halfWidthDeg"] * D2R
        tb0 = self.theta_bottom(0.0)
        self.s_top = 1 - ap["topDeg"] * D2R / tb0
        self.s_bot = 1 - ap["bottomDeg"] * D2R / tb0

    # -- superficie ------------------------------------------------------------------------------
    def theta_bottom(self, phi):
        c = math.cos(phi)
        b = self.bottom
        deg = b["side"] + (b["front"] - b["side"]) * max(c, 0) ** 2 + (b["rear"] - b["side"]) * max(-c, 0) ** 2
        return deg * D2R

    def point(self, phi, theta, offset=0.0):
        s = self.size
        a = s["halfWidthM"]
        b = (s["frontM"] + s["rearM"]) / 2 + (s["frontM"] - s["rearM"]) / 2 * math.cos(phi)
        if theta <= math.pi / 2:
            st, z = math.sin(theta), s["topM"] * math.cos(theta)
        else:
            # Parte baja casi cilíndrica: baja lowerM cada 40 grados y se estrecha poco a poco.
            t = (theta - math.pi / 2) / (40 * D2R)
            st, z = 1 - s["lowerTaper"] * t * t, -s["lowerM"] * t
        x, y = -a * st * math.sin(phi), b * st * math.cos(phi)
        chin = self.spec["chinForwardM"] * smoothstep(92 * D2R, self.bottom["front"] * D2R, theta) * max(math.cos(phi), 0)
        p = Vector((x, y + chin, z))
        if offset:
            p += self.normal(phi, theta) * offset
        return p

    def normal(self, phi, theta):
        e = 1e-4
        t = min(max(theta, 2e-4), math.pi - 2e-4)
        if theta < 1e-3:
            return Vector((0, 0, 1))
        dp = self.point(phi + e, t) - self.point(phi - e, t)
        dt = self.point(phi, t + e) - self.point(phi, t - e)
        n = dt.cross(dp)
        n.normalize()
        return n

    def theta_of(self, phi, s):
        return self.theta_bottom(phi) * (1 - s)

    # -- coordenadas nominales -------------------------------------------------------------------
    def u_nominal(self, phi):
        uh = self.nominal["uHalf"]
        a = abs(phi)
        u = a / self.h * uh if a <= self.h else uh + (a - self.h) / (math.pi - self.h) * (0.5 - uh)
        return math.copysign(u, phi)

    def v_nominal(self, s):
        n = self.nominal
        knots = [(0.0, 0.0), (self.s_bot, n["vBottom"]), (self.s_top, n["vTop"]), (1.0, 1.0)]
        for (s0, v0), (s1, v1) in zip(knots, knots[1:]):
            if s <= s1:
                return v0 + (s - s0) / (s1 - s0) * (v1 - v0)
        return 1.0

    def uv(self, phi, s):
        return (self.u_nominal(phi) + 0.5, self.v_nominal(s))

    def uv_at(self, phi, theta):
        return self.uv(phi, 1 - theta / self.theta_bottom(phi))

    # -- rejilla ---------------------------------------------------------------------------------
    def columns(self, n):
        """Ángulos phi con columnas exactas en los bordes de la abertura (±h)."""
        n_ap = max(4, int(round(n * 2 * self.h / (2 * math.pi) / 2)) * 2)
        n_out = max(8, n - n_ap)
        cols = [-self.h + 2 * self.h * k / n_ap for k in range(n_ap)]
        cols += [self.h + (2 * math.pi - 2 * self.h) * k / n_out for k in range(n_out)]
        return [((c + math.pi) % (2 * math.pi)) - math.pi if c > math.pi else c for c in cols], n_ap

    def rows(self, n):
        """s de 0 (borde inferior) a 1 (cénit) con filas exactas en los bordes de la abertura."""
        spans = [(0.0, self.s_bot), (self.s_bot, self.s_top), (self.s_top, 1.0)]
        total = 1.0
        out = []
        for a, b in spans:
            k = max(2, int(round(n * (b - a) / total)))
            out += [a + (b - a) * i / k for i in range(k)]
        out.append(1.0)
        return out


def unwrap_u(values):
    """U de una cara sin saltar la costura de la nuca (la textura se repite)."""
    first = values[0]
    return [u + round(first - u) for u in values]


class MeshBuilder:
    def __init__(self):
        self.verts, self.faces, self.uvs, self.normals = [], [], [], []

    def vert(self, p, n=None):
        self.verts.append(tuple(p))
        self.normals.append(tuple(n) if n is not None else None)
        return len(self.verts) - 1

    def face(self, idx, uv=None):
        self.faces.append(tuple(idx))
        if uv is not None:
            us = unwrap_u([q[0] for q in uv])
            uv = [(u, q[1]) for u, q in zip(us, uv)]
        self.uvs.append(uv)

    def build(self, name, material, collection, smooth=True):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        if any(uv is not None for uv in self.uvs):
            layer = mesh.uv_layers.new(name="UVMap")
            k = 0
            for poly, uv in zip(mesh.polygons, self.uvs):
                for j, li in enumerate(poly.loop_indices):
                    layer.data[li].uv = uv[j] if uv is not None else (0.0, 0.0)
                k += 1
        mesh.materials.append(material)
        mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
        if smooth and all(n is not None for n in self.normals):
            mesh.normals_split_custom_set_from_vertices(self.normals)
        ob = bpy.data.objects.new(name, mesh)
        collection.objects.link(ob)
        return ob


def build_helmet(shell, lod, materials, collection, root):
    """Crea las piezas del casco de una época en `collection`, hijas de `root`. Devuelve {nombre: objeto}."""
    spec = shell.spec
    cols, n_ap = shell.columns(lod["columns"])
    rows = shell.rows(lod["rows"])
    nc, nr = len(cols), len(rows)
    i_bot, i_top = rows.index(shell.s_bot), rows.index(shell.s_top)
    corner = spec["aperture"]["cornerDeg"] * D2R

    radius = corner
    i_mid = (i_bot + i_top) / 2

    def param(i, j):
        j %= nc
        phi, s = cols[j], rows[i]
        theta = shell.theta_of(phi, s)
        # Esquinas de la abertura redondeadas: los vértices del borde que caen en el cuadrado de cada esquina se
        # llevan al arco de radio cornerDeg (en grados de phi y theta).
        on_edge = i_bot <= i <= i_top and 0 <= j <= n_ap and (i in (i_bot, i_top) or j in (0, n_ap))
        if on_edge and radius > 0:
            th_top = shell.theta_of(phi, shell.s_top)
            th_bot = shell.theta_of(phi, shell.s_bot)
            cphi = -shell.h + radius if phi < 0 else shell.h - radius
            cth = th_top + radius if i <= i_mid else th_bot - radius
            dphi, dth = phi - cphi, theta - cth
            if abs(dphi) > 0 and abs(dth) > 0 and (dphi < 0) == (phi < 0) and (dth < 0) == (i <= i_mid):
                d = math.hypot(dphi, dth)
                phi, theta = cphi + dphi / d * radius, cth + dth / d * radius
        return phi, theta

    def is_aperture(i, j):
        return i_bot <= i < i_top and j < n_ap

    def is_chin(i, j):
        return i < i_bot and j < n_ap

    parts = {}

    def surface(name, material, select, offset=0.0, flip=False):
        mb = MeshBuilder()
        index = {}

        def vid(i, j):
            j %= nc
            key = (min(i, nr - 1), 0 if i == nr - 1 else j)
            if key not in index:
                phi, theta = param(*key) if key[0] < nr - 1 else (0.0, 0.0)
                n = shell.normal(phi, theta)
                index[key] = mb.vert(shell.point(phi, theta, offset), -n if flip else n)
            return index[key]

        for i in range(nr - 1):
            for j in range(nc):
                if not select(i, j):
                    continue
                phis = (cols[j], cols[(j + 1) % nc])
                if i + 1 == nr - 1:
                    idx = [vid(i, j), vid(i, j + 1), vid(i + 1, 0)]
                    uv = [shell.uv(phis[0], rows[i]), shell.uv(phis[1], rows[i]), (shell.u_nominal((phis[0] + phis[1]) / 2 if abs(phis[1] - phis[0]) < math.pi else math.pi) + 0.5, 1.0)]
                else:
                    idx = [vid(i, j), vid(i, j + 1), vid(i + 1, j + 1), vid(i + 1, j)]
                    uv = [shell.uv(phis[0], rows[i]), shell.uv(phis[1], rows[i]), shell.uv(phis[1], rows[i + 1]), shell.uv(phis[0], rows[i + 1])]
                if flip:
                    idx, uv = idx[::-1], uv[::-1]
                # La costura de la nuca: phi salta de +pi a -pi entre columnas.
                if phis[1] < phis[0]:
                    uv = [(q[0] + (1.0 if q[0] < 0.5 else 0.0), q[1]) for q in uv]
                mb.face(idx, uv)
        return mb.build(name, material, collection)

    parts["shell"] = surface("shell", materials["livery"], lambda i, j: not is_aperture(i, j) and not is_chin(i, j))
    parts["chin"] = surface("chin", materials["livery"], is_chin)
    parts["interior"] = surface("interior", materials["interior"], lambda i, j: not is_aperture(i, j), offset=-shell.thickness, flip=True)

    # Junta de la visera y canto inferior: une la superficie exterior con la interior.
    mb = MeshBuilder()
    loop = [(i_bot, j) for j in range(0, n_ap + 1)] + [(i, n_ap) for i in range(i_bot + 1, i_top + 1)]
    loop += [(i_top, j) for j in range(n_ap - 1, -1, -1)] + [(i, 0) for i in range(i_top - 1, i_bot, -1)]
    rim_strip(mb, shell, [param(i, j) for i, j in loop], closed=True, inward=True)
    bottom = [param(0, j) for j in range(nc)]
    rim_strip(mb, shell, bottom, closed=True, inward=False)
    parts["visor_seal"] = mb.build("visor_seal", materials["trim"], collection)

    parts.update(build_visor(shell, lod, materials, collection))
    if spec.get("spoiler"):
        parts["spoiler"] = build_spoiler(shell, spec["spoiler"], lod, materials, collection)
    if spec.get("chinSpoiler"):
        parts["chin_spoiler"] = build_chin_spoiler(shell, spec["chinSpoiler"], lod, materials, collection)
    if spec.get("topVent"):
        parts["top_vent"] = build_top_vent(shell, spec["topVent"], lod, materials, collection)
    if spec.get("hansPosts"):
        parts["hans_posts"] = build_hans_posts(shell, spec["hansPosts"], lod, materials, collection)
    for ob in parts.values():
        ob.parent = root
    return parts


def rim_strip(mb, shell, params, closed, inward):
    """Tira de la junta: del borde exterior al interior (grosor de la carcasa) con un pequeño labio redondeado."""
    t = shell.thickness
    rings = []
    for phi, theta in params:
        n = shell.normal(phi, theta)
        p = shell.point(phi, theta)
        ring = [p + n * 0.0015, p - n * (t * 0.5), p - n * t]
        if not inward:
            down = Vector((0, 0, -1))
            ring = [p, p + down * 0.004 - n * (t * 0.4), p - n * t]
        rings.append([mb.vert(q) for q in ring])
    count = len(rings)
    for k in range(count if closed else count - 1):
        a, b = rings[k], rings[(k + 1) % count]
        for r in range(len(a) - 1):
            mb.face([a[r], b[r], b[r + 1], a[r + 1]] if inward else [a[r + 1], b[r + 1], b[r], a[r]])


def build_visor(shell, lod, materials, collection):
    spec = shell.spec["visor"]
    ap = shell.spec["aperture"]
    parts = {}
    half = shell.h + spec["overlapDeg"] * D2R
    th_top = (ap["topDeg"] - spec["aboveDeg"]) * D2R
    th_bot = (ap["bottomDeg"] + spec["belowDeg"]) * D2R
    nc, nr = lod["visorColumns"], lod["visorRows"]
    radius = 0.145

    def surface(name, material, t0, t1, offset, rows):
        mb = MeshBuilder()
        grid = []
        for i in range(rows + 1):
            row = []
            for j in range(nc + 1):
                phi = -half + 2 * half * j / nc
                tb = shell.theta_bottom(phi) / shell.theta_bottom(0)
                theta = (t0 + (t1 - t0) * i / rows) * tb
                # Extremos de la visera redondeados hacia los pivotes.
                edge = abs(phi) / half
                theta = th_mid + (theta - th_mid) * (1 - 0.35 * max(edge - 0.75, 0) / 0.25)
                row.append(mb.vert(shell.point(phi, theta, offset), shell.normal(phi, theta)))
            grid.append(row)
        for i in range(rows):
            for j in range(nc):
                uv = [(j / nc, 1 - i / rows), ((j + 1) / nc, 1 - i / rows), ((j + 1) / nc, 1 - (i + 1) / rows), (j / nc, 1 - (i + 1) / rows)]
                mb.face([grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]], [uv[0], uv[3], uv[2], uv[1]])
        return mb.build(name, material, collection)

    th_mid = (th_top + th_bot) / 2
    parts["visor"] = surface("visor", materials["visor"], th_top, th_bot, spec["offsetM"], nr)
    strip_deg = spec["stripHeightM"] / radius
    parts["visor_strip"] = surface("visor_strip", materials["visor_strip"], th_top - 0.004, th_top + strip_deg, spec["offsetM"] + 0.0012, max(1, nr // 4))

    # Pivotes de la visera y lengüeta de las láminas tear-off.
    mb = MeshBuilder()
    for sign in (1, -1):
        phi = sign * spec["pivotDeg"] * D2R
        theta = th_mid * shell.theta_bottom(phi) / shell.theta_bottom(0)
        disc(mb, shell.point(phi, theta, spec["offsetM"]), shell.normal(phi, theta), 0.009, 0.003, lod["partSegments"])
    if spec.get("tearOffTab"):
        phi = (shell.h + spec["overlapDeg"] * D2R * 0.4)
        theta = (th_bot - 2 * D2R)
        p = shell.point(phi, theta, spec["offsetM"] + 0.002)
        n = shell.normal(phi, theta)
        box(mb, p, n, Vector((0, 0, 1)), (0.01, 0.018, 0.002))
    parts["visor_pivots"] = mb.build("visor_pivots", materials["trim"], collection)
    return parts


def disc(mb, centre, normal, radius, height, segments):
    t = normal.orthogonal().normalized()
    b = normal.cross(t)
    base = [centre - normal * 0.002 + (t * math.cos(a) + b * math.sin(a)) * radius for a in (2 * math.pi * k / segments for k in range(segments))]
    top = [q + normal * (height + 0.002) for q in base]
    ib = [mb.vert(q) for q in base]
    it = [mb.vert(q) for q in top]
    c = mb.vert(centre + normal * (height + 0.0035))
    for k in range(segments):
        k2 = (k + 1) % segments
        mb.face([ib[k], ib[k2], it[k2], it[k]])
        mb.face([it[k], it[k2], c])


def box(mb, centre, normal, up, size):
    side = up.cross(normal).normalized()
    up = normal.cross(side).normalized()
    sx, sy, sz = size
    corners = []
    for dz in (-1, 1):
        for dy in (-1, 1):
            for dx in (-1, 1):
                corners.append(mb.vert(centre + side * dx * sx / 2 + up * dy * sy / 2 + normal * dz * sz / 2))
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        mb.face([corners[i] for i in f])


def build_spoiler(shell, spec, lod, materials, collection):
    """Alerón trasero: perfil triangular que nace en la carcasa y acaba en un borde de fuga levantado."""
    mb = MeshBuilder()
    k_n = lod["partSegments"] + 1
    hs = spec["halfSpanDeg"] * D2R
    rows = []
    for k in range(k_n):
        f = -1 + 2 * k / (k_n - 1)
        phi = math.pi + f * hs
        phi = phi - 2 * math.pi if phi > math.pi else phi
        taper = math.sin(math.pi * (k / (k_n - 1))) ** 0.6
        th1 = (spec["thetaDeg"] + spec["sweepDeg"] * f * f) * D2R
        th2 = th1 + spec["chordDeg"] * D2R
        n2 = shell.normal(phi, th2)
        b1 = shell.point(phi, th1, -0.001)
        tip = shell.point(phi, th2, -0.001) + n2 * (spec["heightM"] * taper + 0.0005)
        b2 = shell.point(phi, th2 + 3 * D2R, -0.001)
        rows.append(([mb.vert(b1), mb.vert(tip), mb.vert(b2)], [shell.uv_at(phi, th1), shell.uv_at(phi, th2), shell.uv_at(phi, th2 + 3 * D2R)]))
    for k in range(k_n - 1):
        (a, ua), (b, ub) = rows[k], rows[k + 1]
        mb.face([a[0], b[0], b[1], a[1]], [ua[0], ub[0], ub[1], ua[1]])
        mb.face([a[1], b[1], b[2], a[2]], [ua[1], ub[1], ub[2], ua[2]])
    return mb.build("spoiler", materials["livery"], collection, smooth=False)


def build_chin_spoiler(shell, spec, lod, materials, collection):
    mb = MeshBuilder()
    k_n = lod["partSegments"] + 1
    hs = spec["halfSpanDeg"] * D2R
    rows = []
    for k in range(k_n):
        phi = -hs + 2 * hs * k / (k_n - 1)
        taper = math.sin(math.pi * k / (k_n - 1)) ** 0.5
        tb = shell.theta_bottom(phi)
        n = shell.normal(phi, tb)
        b1 = shell.point(phi, tb - 6 * D2R, -0.001)
        b2 = shell.point(phi, tb, -0.001)
        tip = b2 + (n * 0.5 + Vector((0, 0.3, -0.8))).normalized() * spec["heightM"] * taper
        rows.append(([mb.vert(b1), mb.vert(tip), mb.vert(b2 - n * 0.006)], [shell.uv_at(phi, tb - 6 * D2R), shell.uv_at(phi, tb), shell.uv_at(phi, tb)]))
    for k in range(k_n - 1):
        (a, ua), (b, ub) = rows[k], rows[k + 1]
        mb.face([a[0], a[1], b[1], b[0]], [ua[0], ua[1], ub[1], ub[0]])
        mb.face([a[1], a[2], b[2], b[1]], [ua[1], ua[2], ub[2], ub[1]])
    return mb.build("chin_spoiler", materials["livery"], collection, smooth=False)


def build_top_vent(shell, spec, lod, materials, collection):
    """Toma de aire sobre la visera: joroba pintada con la librea y boca negra hacia delante."""
    visor = shell.spec["visor"]
    ap = shell.spec["aperture"]
    hw = spec["halfWidthDeg"] * D2R
    th_f = (ap["topDeg"] - visor["aboveDeg"] - spec["frontGapDeg"]) * D2R
    th_r = th_f - spec["lengthDeg"] * D2R
    nc = max(4, lod["partSegments"] // 2)
    nr = max(3, lod["partSegments"] // 3)
    top = MeshBuilder()
    grid = []
    front = []
    for i in range(nr + 1):
        t = i / nr                                    # 0 = trasera, 1 = boca
        row = []
        for j in range(nc + 1):
            phi = -hw + 2 * hw * j / nc
            edge = 1 - abs(phi / hw) ** 4
            theta = th_r + (th_f - th_r) * t
            h = spec["heightM"] * (t ** 0.6) * edge
            p = shell.point(phi, theta, h - 0.0005)
            row.append((top.vert(p), shell.uv_at(phi, theta)))
            if i == nr:
                front.append((p, shell.point(phi, theta, -0.001)))
        grid.append(row)
    for i in range(nr):
        for j in range(nc):
            a, b, c, d = grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]
            top.face([a[0], d[0], c[0], b[0]], [a[1], d[1], c[1], b[1]])
    ob = top.build("top_vent", materials["livery"], collection, smooth=False)
    mouth = MeshBuilder()
    pairs = [(mouth.vert(p), mouth.vert(q)) for p, q in front]
    for j in range(len(pairs) - 1):
        mouth.face([pairs[j][0], pairs[j][1], pairs[j + 1][1], pairs[j + 1][0]])
    m = mouth.build("top_vent_mouth", materials["trim"], collection, smooth=False)
    m.parent = ob
    return ob


def build_hans_posts(shell, spec, lod, materials, collection):
    mb = MeshBuilder()
    for sign in (1, -1):
        phi = sign * spec["phiDeg"] * D2R
        theta = spec["thetaDeg"] * D2R
        disc(mb, shell.point(phi, theta), shell.normal(phi, theta), spec["radiusM"], spec["lengthM"], max(6, lod["partSegments"] // 2))
    return mb.build("hans_posts", materials["trim"], collection, smooth=False)


def hans_post_tips(shell):
    """Punta de cada poste HANS en el marco del casco (para las correas del cuerpo)."""
    spec = shell.spec.get("hansPosts")
    if not spec:
        return []
    out = []
    for sign in (1, -1):
        phi = sign * spec["phiDeg"] * D2R
        theta = spec["thetaDeg"] * D2R
        out.append(shell.point(phi, theta) + shell.normal(phi, theta) * spec["lengthM"])
    return out
