"""Herramientas y equipamiento de boxes en GLB, por época (HUD-PIT §6.2 y §11; ADR-001, RF-SIM-12, RF-3D-02, RF-3D-06,
RNF-02, RNF-03, RNF-05). Lo lanza build_assets.py crew:

  blender -b --python-exit-code 1 --python build_crew_tools.py -- <trabajo.json>

Todo es modelado propio. Marco glTF de cada pieza: X derecha, Y arriba, -Z hacia delante (hacia el coche), metros. El origen es
el sitio por el que la vista la coloca: la empuñadura en lo que va en la mano, el suelo bajo el apoyo en los gatos y el suelo en
el equipamiento. Los puntos de agarre, la boca y la salida de la manguera están en assets.config.json crew.tools.anchors.
Ranuras `accent` y `primary`: los colores del equipo (three.js). Los nodos `lever`, `lamp_*` y `blanket` los mueve la vista.
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import log, script_args  # noqa: E402

MATERIALS = {
    "tool_metal": ("#A9ADB3", 0.32, 0.9), "tool_dark": ("#1C1E22", 0.5, 0.2), "tool_grey": ("#5B6068", 0.45, 0.5), "tool_gold": ("#C99A3A", 0.35, 0.8),
    "rubber": ("#0F1012", 0.85, 0.0), "carbon": ("#16181B", 0.3, 0.3), "accent": ("#D8B45A", 0.45, 0.1), "primary": ("#1E2A44", 0.42, 0.1),
    "yellow": ("#E8B800", 0.5, 0.0), "white": ("#F1F0EA", 0.5, 0.0), "tyre": ("#141414", 0.9, 0.0), "tyre_band": ("#E8E4D8", 0.6, 0.0),
    "rim": ("#2A2C30", 0.4, 0.7), "blanket": ("#1E2A44", 0.85, 0.0), "lollipop_face": ("#F3F1E9", 0.5, 0.0), "lollipop_ring": ("#C8102E", 0.5, 0.0),
    "lamp_red": ("#FF1408", 0.3, 0.0), "lamp_green": ("#22E04C", 0.3, 0.0), "extinguisher": ("#C8102E", 0.35, 0.1), "brass": ("#B98B3E", 0.3, 0.9),
}
GLOW = {"lamp_red": 5.0, "lamp_green": 5.0}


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
    rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if name in GLOW:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = GLOW[name]
    return mat


def P(p):
    """glTF -> Blender."""
    return Vector((p[0], -p[2], p[1]))


AXES = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}


class Kit:
    """Piezas de una herramienta, en el marco glTF; `node` abre un nodo aparte (palancas, lámparas)."""

    def __init__(self):
        self.parts = {"body": []}
        self.here = "body"

    def node(self, name):
        self.here = name
        self.parts.setdefault(name, [])
        return self

    def add(self, bm, mat, bevel=0.0, segments=2):
        if bevel:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
            bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=segments, profile=0.6, affect="EDGES", clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        mesh = bpy.data.meshes.new(mat)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(material(mat))
        ob = bpy.data.objects.new(mat, mesh)
        bpy.context.scene.collection.objects.link(ob)
        self.parts[self.here].append(ob)

    def box(self, mat, size, at, bevel=0.004, turn=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        spin = Matrix.Rotation(math.radians(turn[1]), 4, "Z") @ Matrix.Rotation(-math.radians(turn[2]), 4, "Y") @ Matrix.Rotation(math.radians(turn[0]), 4, "X")
        bmesh.ops.transform(bm, matrix=Matrix.Translation(P(at)) @ spin @ Matrix.Diagonal((size[0], size[2], size[1], 1)), verts=bm.verts)
        self.add(bm, mat, min(bevel, min(size) * 0.3))

    def lathe(self, mat, at, axis, profile, segments=28, hollow=False):
        """Pieza torneada: profile = [(avance por el eje, radio)] desde `at`; `hollow`: el perfil es un anillo cerrado."""
        d = P(AXES[axis] if isinstance(axis, str) else axis).normalized()
        turn = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
        bm = bmesh.new()
        rings = []
        for along, radius in profile:
            rings.append([bm.verts.new((radius * math.cos(2 * math.pi * k / segments), radius * math.sin(2 * math.pi * k / segments), along)) for k in range(segments)] if radius > 1e-5 else [bm.verts.new((0, 0, along))])
        for a, b in zip(rings, rings[1:] + (rings[:1] if hollow else [])):
            for k in range(segments):
                quad = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]
                quad = [v for i, v in enumerate(quad) if v not in quad[:i]]
                if len(quad) > 2:
                    bm.faces.new(quad)
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            if len(ring) > 1 and not hollow:
                bm.faces.new(ring[::-1] if flip else ring)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(P(at)) @ turn, verts=bm.verts)
        self.add(bm, mat)

    def rod(self, mat, a, b, radius, segments=16):
        d = Vector(b) - Vector(a)
        n = d.length
        r = radius
        self.lathe(mat, a, tuple(d / n), [(0, r * 0.7), (r * 0.3, r), (n - r * 0.3, r), (n, r * 0.7)], segments)

    def pipe(self, mat, points, radius, segments=14, steps=8):
        """Tubo por unos puntos, con las curvas redondeadas (Catmull-Rom)."""
        pts = [Vector(p) for p in points]
        path = []
        for i in range(len(pts) - 1):
            p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
            for k in range(steps):
                t = k / steps
                path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        path.append(pts[-1])
        bm = bmesh.new()
        side = None
        rings = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            side = (d.orthogonal() if side is None else side - d * side.dot(d)).normalized()
            up = d.cross(side)
            rings.append([bm.verts.new(P(p + side * radius * math.cos(2 * math.pi * k / segments) + up * radius * math.sin(2 * math.pi * k / segments))) for k in range(segments)])
        for a, b in zip(rings, rings[1:]):
            for k in range(segments):
                bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        self.add(bm, mat)

    def castor(self, at, radius=0.05, width=0.03):
        x, y, z = at
        self.lathe("rubber", (x - width / 2, radius, z), "x", [(0, radius * 0.8), (width * 0.2, radius), (width * 0.8, radius), (width, radius * 0.8)], 18)
        self.lathe("tool_metal", (x - width * 0.56, radius, z), "x", [(0, radius * 0.45), (width * 1.12, radius * 0.45)], 12)
        if y > radius:
            self.rod("tool_dark", (x, radius, z), (x, y, z), 0.01, 8)


# ------------------------------------------------------------------------------------------------ pistolas

def gun(k):
    """Pistola moderna: cuerpo de dos cámaras, boca larga con imán, empuñadura bajo el cuerpo y gatillo doble."""
    k.lathe("tool_metal", (0, 0.075, -0.115), (0, 0, -1), [(0, 0.05), (0.012, 0.054), (0.05, 0.05), (0.07, 0.038), (0.085, 0.036)])
    k.lathe("carbon", (0, 0.075, 0.1), (0, 0, -1), [(0, 0.02), (0.008, 0.045), (0.03, 0.054), (0.14, 0.056), (0.2, 0.054), (0.216, 0.048)])
    for z in (0.045, 0.02, -0.005):
        k.lathe("tool_dark", (0, 0.075, z), (0, 0, -1), [(0, 0.0555), (0.003, 0.059), (0.009, 0.059), (0.012, 0.0555)])
    k.lathe("tool_metal", (0, 0.075, -0.2), (0, 0, -1), [(0, 0.03), (0.02, 0.03), (0.03, 0.041), (0.115, 0.043), (0.125, 0.047), (0.15, 0.047), (0.15, 0.036), (0.09, 0.033)])
    k.lathe("yellow", (0, 0.075, -0.305), (0, 0, -1), [(0, 0.044), (0.006, 0.0455), (0.012, 0.044)])
    k.box("rubber", (0.034, 0.12, 0.046), (0, -0.012, 0.006), 0.012, (-10, 0, 0))
    k.box("tool_metal", (0.05, 0.018, 0.06), (0, -0.078, 0.02), 0.006, (-10, 0, 0))
    k.pipe("tool_dark", [(0, 0.035, -0.045), (0, 0.005, -0.066), (0, -0.04, -0.06), (0, -0.07, -0.018)], 0.006, 8, 5)
    k.box("accent", (0.014, 0.034, 0.012), (0, 0.022, -0.028), 0.004)
    k.pipe("tool_dark", [(-0.04, 0.09, -0.055), (-0.1, 0.1, -0.065), (-0.118, 0.075, -0.07), (-0.1, 0.05, -0.065), (-0.042, 0.058, -0.055)], 0.011, 10, 5)
    k.lathe("tool_metal", (0, -0.085, 0.022), (0, -1, 0.15), [(0, 0.014), (0.014, 0.014), (0.016, 0.018), (0.036, 0.018), (0.04, 0.013), (0.07, 0.012)], 16)
    k.box("accent", (0.002, 0.03, 0.09), (0.0565, 0.082, 0.035), 0.0005)
    k.box("accent", (0.002, 0.03, 0.09), (-0.0565, 0.082, 0.035), 0.0005)
    k.lathe("tool_metal", (0, 0.075, 0.1), "z", [(0, 0.022), (0.01, 0.02), (0.016, 0.01)], 16)


def gun_classic(k):
    """Pistola de impacto de taller: cuerpo de aluminio, puño de pistola y vaso hexagonal."""
    k.lathe("tool_grey", (0, 0.07, 0.085), (0, 0, -1), [(0, 0.03), (0.01, 0.05), (0.07, 0.056), (0.13, 0.056), (0.17, 0.044), (0.2, 0.03)])
    k.lathe("tool_metal", (0, 0.07, 0.088), (0, 0, -1), [(-0.01, 0.018), (0.0, 0.034), (0.014, 0.05)])
    k.lathe("tool_metal", (0, 0.07, -0.115), (0, 0, -1), [(0, 0.017), (0.03, 0.017), (0.032, 0.04), (0.11, 0.042), (0.112, 0.034), (0.07, 0.03)], 6)
    k.box("tool_grey", (0.036, 0.13, 0.05), (0, -0.01, 0.03), 0.012, (-8, 0, 0))
    k.box("tool_dark", (0.016, 0.034, 0.014), (0, 0.02, -0.002), 0.004)
    k.pipe("tool_metal", [(0.045, 0.1, -0.03), (0.09, 0.125, -0.035), (0.13, 0.13, -0.035)], 0.011, 10, 4)
    k.lathe("rubber", (0.1, 0.128, -0.035), "x", [(0, 0.016), (0.09, 0.016), (0.095, 0.01)], 14)
    k.lathe("brass", (0, -0.075, 0.04), (0, -1, 0.1), [(0, 0.012), (0.02, 0.017), (0.034, 0.017), (0.036, 0.011), (0.06, 0.011)], 12)
    for a in range(4):
        x, y = 0.043 * math.cos(math.pi / 4 + a * math.pi / 2), 0.043 * math.sin(math.pi / 4 + a * math.pi / 2)
        k.lathe("tool_metal", (x, 0.07 + y, -0.06), "z", [(0, 0.006), (0.008, 0.006)], 6)


# ------------------------------------------------------------------------------------------------ gatos

def jack_front(k):
    """Gato delantero giratorio: el operario se queda a un lado del morro. Apoyo en el origen; mango hacia +Z."""
    for x in (-0.15, 0.15):
        k.box("carbon", (0.045, 0.05, 0.62), (x, 0.075, 0.14), 0.01)
        k.castor((x, 0.07, -0.12), 0.045, 0.035)
        k.castor((x, 0.07, 0.42), 0.055, 0.035)
    for z in (-0.1, 0.16, 0.4):
        k.box("carbon", (0.32, 0.036, 0.05), (0, 0.075, z), 0.008)
    k.lathe("tool_metal", (0, 0.09, 0.3), "y", [(0, 0.085), (0.02, 0.085), (0.025, 0.06), (0.05, 0.06)], 28)
    k.lathe("yellow", (0, 0.108, 0.3), "y", [(0, 0.0855), (0.006, 0.0855)], 28)
    k.node("lever")
    k.pipe("carbon", [(0, 0.16, 0.3), (0, 0.135, 0.12), (0, 0.13, -0.02)], 0.026, 12, 6)
    k.box("tool_metal", (0.09, 0.05, 0.08), (0, 0.15, 0.28), 0.012)
    k.box("tool_metal", (0.3, 0.02, 0.09), (0, 0.145, 0.0), 0.005)
    k.box("rubber", (0.31, 0.018, 0.1), (0, 0.163, 0.0), 0.006)
    for x in (-0.15, 0.15):
        k.box("accent", (0.012, 0.055, 0.1), (x, 0.17, 0.0), 0.004)
    k.pipe("carbon", [(0, 0.16, 0.3), (0, 0.3, 0.52), (0, 0.62, 0.86), (0, 0.8, 1.04)], 0.02, 14, 6)
    k.rod("carbon", (-0.24, 0.8, 1.04), (0.24, 0.8, 1.04), 0.015)
    for x in (-0.17, 0.17):
        k.lathe("rubber", (x - 0.065, 0.8, 1.04), "x", [(0, 0.017), (0.01, 0.021), (0.12, 0.021), (0.13, 0.017)], 16)
    k.pipe("yellow", [(0.05, 0.79, 1.0), (0.09, 0.75, 0.96), (0.05, 0.71, 0.95)], 0.006, 8, 4)


def jack_lever(k):
    """Gato de palanca de tubo soldado (delantero antes del giratorio, y trasero de siempre)."""
    for x in (-0.19, 0.19):
        k.castor((x, 0.06, 0.12), 0.06, 0.04)
    k.rod("tool_metal", (-0.22, 0.06, 0.12), (0.22, 0.06, 0.12), 0.013)
    k.node("lever")
    for x in (-0.13, 0.13):
        k.pipe("primary", [(x, 0.15, -0.03), (x, 0.09, 0.08), (x, 0.12, 0.2), (x * 0.5, 0.36, 0.52), (x * 0.18, 0.66, 0.9)], 0.017, 12, 5)
    k.rod("primary", (-0.13, 0.12, 0.2), (0.13, 0.12, 0.2), 0.014)
    k.rod("primary", (-0.075, 0.31, 0.46), (0.075, 0.31, 0.46), 0.012)
    k.rod("tool_metal", (-0.19, 0.15, -0.03), (0.19, 0.15, -0.03), 0.016)
    for x in (-0.1, 0.1):
        k.box("tool_metal", (0.07, 0.03, 0.06), (x, 0.168, -0.03), 0.006)
        k.box("rubber", (0.074, 0.014, 0.064), (x, 0.185, -0.03), 0.005)
    k.rod("primary", (0, 0.64, 0.87), (0, 0.8, 1.04), 0.018)
    k.rod("primary", (-0.22, 0.8, 1.04), (0.22, 0.8, 1.04), 0.015)
    for x in (-0.16, 0.16):
        k.lathe("rubber", (x - 0.06, 0.8, 1.04), "x", [(0, 0.016), (0.01, 0.02), (0.11, 0.02), (0.12, 0.016)], 16)


def jack_side(k):
    """Gato lateral para el cambio de morro: columna con apoyo bajo el fondo plano."""
    k.box("carbon", (0.26, 0.03, 0.34), (0, 0.045, 0.1), 0.01)
    for x in (-0.11, 0.11):
        k.castor((x, 0.04, 0.24), 0.04, 0.03)
    k.box("tool_metal", (0.2, 0.05, 0.12), (0, 0.075, -0.05), 0.008)
    k.box("rubber", (0.21, 0.016, 0.13), (0, 0.105, -0.05), 0.005)
    k.lathe("tool_dark", (0, 0.05, 0.16), "y", [(0, 0.045), (0.2, 0.045), (0.21, 0.03), (0.34, 0.03)], 20)
    k.node("lever")
    k.pipe("carbon", [(0, 0.3, 0.16), (0, 0.55, 0.26), (0, 0.8, 0.42)], 0.016, 12, 5)
    k.rod("rubber", (-0.13, 0.8, 0.42), (0.13, 0.8, 0.42), 0.018)


# ------------------------------------------------------------------------------------------------ suelta

def lollipop(k):
    k.rod("tool_metal", (0, 0, 0.62), (0, 0, -1.25), 0.014)
    for z in (0.0, 0.42):
        k.lathe("rubber", (0, 0, z + 0.07), (0, 0, -1), [(0, 0.016), (0.01, 0.02), (0.13, 0.02), (0.14, 0.016)], 14)
    k.lathe("lollipop_ring", (0, -0.011, -1.45), "y", [(0, 0.215), (0.003, 0.22), (0.019, 0.22), (0.022, 0.215)], 44)
    for y in (-0.0135, 0.0115):
        k.lathe("lollipop_face", (0, y, -1.45), "y", [(0, 0.185), (0.002, 0.185)], 44)
        k.box("tool_dark", (0.2, 0.003, 0.045), (0, y + 0.001, -1.4), 0)
        k.box("tool_dark", (0.045, 0.003, 0.16), (0, y + 0.001, -1.49), 0)


def lights(k):
    """Caja de luces que cuelga del brazo sobre el morro: mira al piloto (-Z)."""
    k.box("carbon", (0.62, 0.2, 0.07), (0, 0, 0), 0.016)
    k.box("primary", (0.66, 0.035, 0.09), (0, 0.115, 0), 0.01)
    for x in (-0.2, 0.2):
        k.rod("tool_metal", (x, 0.12, 0), (x, 0.4, 0), 0.01, 10)
    for x in (-0.19, 0.0, 0.19):
        for y in (0.042, -0.048):
            k.lathe("tool_dark", (x, y, -0.033), (0, 0, -1), [(0, 0.05), (0.03, 0.05), (0.03, 0.043), (0.005, 0.04)], 22)
    for name, y in (("lamp_red", 0.042), ("lamp_green", -0.048)):
        k.node(name)
        for x in (-0.19, 0.0, 0.19):
            k.lathe(name, (x, y, -0.036), (0, 0, -1), [(0, 0.039), (0.008, 0.036), (0.013, 0.02), (0.015, 0)], 20)


# ------------------------------------------------------------------------------------------------ repostaje

def nozzle(k):
    """Boquilla del surtidor de 1994-2009: acoplador grueso, dos juegos de asas, luces y retorno de vapor."""
    k.lathe("tool_metal", (0, 0, -0.3), (0, 0, -1), [(0, 0.1), (0.02, 0.108), (0.09, 0.108), (0.1, 0.092), (0.17, 0.088), (0.185, 0.07), (0.25, 0.066), (0.255, 0.054), (0.22, 0.05)], 32)
    k.lathe("carbon", (0, 0, 0.22), (0, 0, -1), [(0, 0.062), (0.03, 0.074), (0.3, 0.082), (0.42, 0.096), (0.52, 0.1)], 32)
    for z in (-0.02, -0.16):
        k.lathe("accent", (0, 0, z), (0, 0, -1), [(0, 0.086 - z * 0.05), (0.004, 0.092 - z * 0.05), (0.022, 0.093 - z * 0.05), (0.026, 0.087 - z * 0.05)], 32)
    for side in (-1, 1):
        k.pipe("tool_dark", [(side * 0.08, 0.0, -0.21), (side * 0.19, 0.02, -0.2), (side * 0.215, 0.02, -0.12), (side * 0.19, 0.02, -0.03), (side * 0.075, 0.0, -0.02)], 0.016, 12, 6)
        k.pipe("tool_dark", [(side * 0.07, 0.0, 0.02), (side * 0.17, 0.02, 0.03), (side * 0.19, 0.02, 0.1), (side * 0.17, 0.02, 0.17), (side * 0.065, 0.0, 0.18)], 0.015, 12, 6)
    k.lathe("tool_metal", (0, 0, 0.21), "z", [(0, 0.066), (0.02, 0.074), (0.07, 0.074), (0.085, 0.062), (0.12, 0.058)], 28)
    k.pipe("rubber", [(0, 0.085, -0.3), (0, 0.13, -0.2), (0, 0.13, 0.02), (0, 0.1, 0.2), (0, 0.07, 0.33)], 0.022, 12, 6)
    k.box("tool_dark", (0.07, 0.035, 0.12), (0, 0.105, -0.1), 0.008)
    k.node("lamp_red").box("lamp_red", (0.022, 0.014, 0.022), (-0.016, 0.128, -0.075), 0.004)
    k.node("lamp_green").box("lamp_green", (0.022, 0.014, 0.022), (0.016, 0.128, -0.075), 0.004)


def nozzle_early(k):
    """Boquilla de 1982-83: manguera de gran diámetro con válvula de palanca."""
    k.lathe("tool_metal", (0, 0, -0.22), (0, 0, -1), [(0, 0.075), (0.02, 0.085), (0.08, 0.085), (0.09, 0.068), (0.2, 0.062), (0.205, 0.05), (0.17, 0.046)], 28)
    k.lathe("tool_grey", (0, 0, 0.16), (0, 0, -1), [(0, 0.055), (0.02, 0.066), (0.26, 0.068), (0.36, 0.076), (0.385, 0.076)], 28)
    k.rod("tool_metal", (0, 0.05, -0.05), (0, 0.13, -0.05), 0.014, 12)
    k.pipe("primary", [(0, 0.13, -0.05), (0, 0.15, 0.05), (0, 0.16, 0.2)], 0.013, 10, 5)
    for side in (-1, 1):
        k.pipe("tool_dark", [(side * 0.06, 0.0, -0.16), (side * 0.16, 0.02, -0.15), (side * 0.18, 0.02, -0.08), (side * 0.16, 0.02, -0.01), (side * 0.06, 0.0, 0.0)], 0.014, 12, 6)
    k.lathe("brass", (0, 0, 0.15), "z", [(0, 0.06), (0.015, 0.068), (0.05, 0.068), (0.06, 0.056), (0.1, 0.052)], 24)


def fuel_rig(k):
    """Surtidor de 1994-2009: armario sobre ruedas con depósito, manómetro, brazo de la manguera y seta de emergencia."""
    k.box("primary", (0.92, 1.3, 0.72), (0, 0.79, 0), 0.035)
    k.box("tool_dark", (0.96, 0.09, 0.76), (0, 0.14, 0), 0.02)
    k.box("accent", (0.925, 0.05, 0.725), (0, 1.18, 0), 0.008)
    k.box("tool_dark", (0.6, 0.3, 0.03), (0, 1.3 - 0.02, -0.355), 0.008)
    for x in (-0.18, 0.02):
        k.lathe("white", (x, 1.29, -0.368), (0, 0, -1), [(0, 0.068), (0.004, 0.068)], 28)
        k.lathe("tool_metal", (x, 1.29, -0.366), (0, 0, -1), [(0, 0.076), (0.012, 0.076), (0.014, 0.068)], 28)
        k.box("lollipop_ring", (0.006, 0.05, 0.003), (x + 0.012, 1.305, -0.374), 0, (0, 0, -25))
    k.lathe("yellow", (0.2, 1.29, -0.366), (0, 0, -1), [(0, 0.04), (0.01, 0.04)], 20)
    k.lathe("lollipop_ring", (0.2, 1.29, -0.374), (0, 0, -1), [(0, 0.016), (0.02, 0.018), (0.024, 0.03), (0.036, 0.026), (0.04, 0)], 20)
    k.lathe("tool_metal", (0.22, 1.44, 0.08), "y", [(0, 0.12), (0.02, 0.19), (0.3, 0.19), (0.38, 0.13), (0.4, 0.05)], 32)
    k.pipe("tool_metal", [(-0.25, 1.44, 0.1), (-0.25, 1.85, 0.08), (-0.25, 2.0, -0.12), (-0.25, 1.93, -0.36)], 0.045, 16, 7)
    k.lathe("tool_dark", (-0.25, 1.95, -0.33), (0, -0.3, -1), [(0, 0.055), (0.02, 0.066), (0.07, 0.066), (0.09, 0.055)], 20)
    for x in (-0.38, 0.38):
        for z in (-0.28, 0.28):
            k.castor((x, 0.1, z), 0.075, 0.045)
    k.pipe("tool_metal", [(-0.47, 0.75, 0.36), (-0.47, 0.98, 0.46), (0.47, 0.98, 0.46), (0.47, 0.75, 0.36)], 0.016, 10, 5)


def keg(k):
    """Barril presurizado de 1982-83 sobre su carro, con regulador y manómetro."""
    k.lathe("tool_metal", (0, 0.24, 0), "y", [(0, 0.2), (0.03, 0.25), (0.12, 0.27), (0.16, 0.285), (0.2, 0.27), (0.62, 0.27), (0.66, 0.285), (0.7, 0.27), (0.8, 0.25), (0.84, 0.16), (0.85, 0.05)], 36)
    k.lathe("brass", (0, 1.08, 0), "y", [(0, 0.04), (0.05, 0.04), (0.06, 0.055), (0.09, 0.055), (0.1, 0.03), (0.16, 0.025)], 20)
    k.lathe("white", (0.1, 1.2, -0.02), (0, 0, -1), [(0, 0.05), (0.02, 0.05)], 24)
    k.rod("tool_metal", (0, 1.16, 0), (0.1, 1.2, -0.01), 0.01, 10)
    k.box("primary", (0.66, 0.05, 0.66), (0, 0.2, 0), 0.012)
    for x in (-0.28, 0.28):
        k.castor((x, 0.18, 0.2), 0.09, 0.05)
        k.rod("primary", (x * 0.9, 0.02, -0.26), (x * 0.9, 0.2, -0.26), 0.018, 10)
    k.pipe("primary", [(-0.28, 0.2, 0.32), (-0.26, 0.75, 0.38), (-0.2, 1.12, 0.46), (0.2, 1.12, 0.46), (0.26, 0.75, 0.38), (0.28, 0.2, 0.32)], 0.017, 12, 6)


def extinguisher(k):
    """Extintor con lanza: origen en el asa de la botella."""
    k.lathe("extinguisher", (0, -0.62, 0), "y", [(0, 0.06), (0.012, 0.085), (0.42, 0.085), (0.48, 0.07), (0.52, 0.032), (0.54, 0.028)], 30)
    k.lathe("white", (0, -0.4, 0), "y", [(0, 0.0855), (0.13, 0.0855)], 30)
    k.lathe("rubber", (0, -0.625, 0), "y", [(0, 0.075), (0.02, 0.088), (0.04, 0.088)], 30)
    k.lathe("brass", (0, -0.085, 0), "y", [(0, 0.03), (0.05, 0.03), (0.06, 0.02)], 18)
    k.lathe("tool_metal", (0, -0.03, 0), "y", [(0, 0.017), (0.075, 0.014)], 14)
    k.box("tool_dark", (0.026, 0.02, 0.17), (0, 0.0, 0.035), 0.006, (6, 0, 0))
    k.box("tool_metal", (0.024, 0.012, 0.15), (0, 0.045, 0.03), 0.004, (14, 0, 0))
    k.lathe("white", (0.045, -0.06, 0), "x", [(0, 0.022), (0.014, 0.022)], 18)


def lance(k):
    """Lanza del extintor, en la otra mano."""
    k.rod("tool_dark", (0, 0, 0.09), (0, 0, -0.16), 0.016)
    k.lathe("rubber", (0, 0, -0.14), (0, 0, -1), [(0, 0.018), (0.05, 0.026), (0.24, 0.055), (0.245, 0.048), (0.1, 0.022)], 24)


def board(k):
    """Tabla ignífuga entre la boca de llenado y el escape caliente (repostaje)."""
    k.box("carbon", (0.62, 0.42, 0.012), (0, 0, -0.02), 0.006)
    for x in (-0.16, 0.16):
        k.pipe("tool_metal", [(x, -0.07, -0.012), (x, -0.07, 0.04), (x, 0.07, 0.04), (x, 0.07, -0.012)], 0.011, 10, 4)


# ------------------------------------------------------------------------------------------------ equipamiento

def bottles(k):
    """Carro de botellas de aire comprimido con su regulador y los enganches de las mangueras."""
    for x, mat in ((-0.27, "primary"), (0.0, "tool_grey"), (0.27, "primary")):
        k.lathe(mat, (x, 0.15, 0), "y", [(0, 0.1), (0.015, 0.115), (1.1, 0.115), (1.2, 0.085), (1.26, 0.04)], 26)
        k.lathe("brass", (x, 1.4, 0), "y", [(0, 0.03), (0.05, 0.03), (0.06, 0.022), (0.1, 0.022)], 14)
        k.lathe("accent", (x, 0.9, 0), "y", [(0, 0.1165), (0.07, 0.1165)], 26)
    k.box("tool_dark", (0.92, 0.05, 0.36), (0, 0.13, 0), 0.012)
    for y in (0.55, 1.05):
        k.box("tool_metal", (0.86, 0.035, 0.012), (0, y, -0.122), 0.003)
        k.box("tool_metal", (0.86, 0.035, 0.012), (0, y, 0.122), 0.003)
    k.rod("tool_metal", (-0.34, 1.52, 0), (0.34, 1.52, 0), 0.016)
    for x in (-0.13, 0.13):
        k.lathe("white", (x, 1.6, -0.02), (0, 0, -1), [(0, 0.045), (0.02, 0.045)], 22)
    for x in (-0.3, -0.1, 0.1, 0.3):
        k.lathe("brass", (x, 1.505, -0.01), (0, -0.4, -1), [(0, 0.012), (0.03, 0.016), (0.05, 0.016)], 10)
    for x in (-0.4, 0.4):
        k.castor((x, 0.11, 0.12), 0.075, 0.045)
        k.castor((x, 0.11, -0.12), 0.05, 0.035)
    k.pipe("tool_metal", [(-0.4, 0.15, 0.16), (-0.4, 1.05, 0.2), (0.4, 1.05, 0.2), (0.4, 0.15, 0.16)], 0.016, 10, 6)


def nose_stand(k):
    """Caballete de morros de repuesto: el morro descansa sobre las dos cunas."""
    for x in (-0.42, 0.42):
        k.pipe("tool_metal", [(x, 0.03, 0.4), (x * 0.8, 0.62, 0.0), (x, 0.03, -0.4)], 0.018, 10, 6)
        k.rod("tool_metal", (x, 0.03, -0.42), (x, 0.03, 0.42), 0.016)
        k.box("rubber", (0.06, 0.04, 0.34), (x * 0.8, 0.64, 0), 0.012)
    k.rod("tool_metal", (-0.34, 0.6, 0), (0.34, 0.6, 0), 0.016)
    k.rod("tool_metal", (-0.38, 0.3, 0.21), (0.38, 0.3, 0.21), 0.012)


def wheel_rack(k):
    """Carro de cuatro ruedas de repuesto con sus mantas térmicas."""
    for y in (0.16, 0.92):
        for z in (-0.2, 0.2):
            k.rod("tool_metal", (-0.86, y, z), (0.86, y, z), 0.016)
        for x in (-0.86, 0.0, 0.86):
            k.rod("tool_metal", (x, y, -0.2), (x, y, 0.2), 0.014)
    for x in (-0.86, 0.86):
        for z in (-0.2, 0.2):
            k.rod("tool_metal", (x, 0.1, z), (x, 1.62, z), 0.017)
            k.castor((x, 0.1, z), 0.055, 0.035)
    for x in (-0.42, 0.42):
        for y in (0.5, 1.26):
            k.lathe("tyre", (x, y, 0.18), (0, 0, -1), [(0, 0.2), (0.0, 0.29), (0.02, 0.32), (0.34, 0.32), (0.36, 0.29), (0.36, 0.2)], 32, hollow=True)
            k.lathe("blanket", (x, y, 0.16), (0, 0, -1), [(0, 0.322), (0.004, 0.334), (0.316, 0.334), (0.32, 0.322)], 32, hollow=True)
            k.lathe("rim", (x, y, 0.165), (0, 0, -1), [(0, 0.05), (0, 0.205), (0.33, 0.205), (0.33, 0.05)], 28)
            k.box("accent", (0.05, 0.05, 0.322), (x + 0.236, y + 0.236, 0), 0.006, (0, 0, 45))


def fan(k):
    """Ventilador de refrigeración para la toma y los pontones."""
    k.lathe("carbon", (0, 0.72, 0.16), (0, 0, -1), [(0, 0.2), (0.01, 0.215), (0.24, 0.19), (0.34, 0.15), (0.35, 0.14), (0.24, 0.17), (0.02, 0.19)], 32, hollow=True)
    k.lathe("tool_metal", (0, 0.72, 0.12), (0, 0, -1), [(0, 0.05), (0.05, 0.06), (0.11, 0.045), (0.12, 0)], 20)
    for a in range(7):
        t = a * 2 * math.pi / 7
        k.box("tool_grey", (0.13, 0.05, 0.006), (0.115 * math.cos(t), 0.72 + 0.115 * math.sin(t), 0.08), 0.002, (24, 0, math.degrees(t)))
    k.rod("tool_metal", (0, 0.1, 0.04), (0, 0.53, 0.04), 0.02)
    k.box("tool_dark", (0.4, 0.03, 0.36), (0, 0.09, 0.02), 0.01)
    for x in (-0.16, 0.16):
        for z in (-0.12, 0.16):
            k.castor((x, 0.08, z), 0.035, 0.025)


def cabinet(k):
    """Carro de herramientas con cajones y bandeja."""
    k.box("primary", (0.86, 0.78, 0.5), (0, 0.55, 0), 0.02)
    k.box("tool_dark", (0.9, 0.035, 0.54), (0, 0.96, 0), 0.012)
    for r in range(5):
        k.box("tool_dark", (0.8, 0.125, 0.012), (0, 0.255 + r * 0.143, -0.253), 0.005)
        k.box("tool_metal", (0.5, 0.012, 0.018), (0, 0.3 + r * 0.143, -0.263), 0.004)
    for x in (-0.36, 0.36):
        for z in (-0.18, 0.18):
            k.castor((x, 0.15, z), 0.065, 0.04)
    k.pipe("tool_metal", [(0.43, 0.8, -0.18), (0.5, 0.86, -0.18), (0.5, 0.86, 0.18), (0.43, 0.8, 0.18)], 0.013, 10, 5)


def wheel(k):
    """Rueda genérica de respaldo (eje en Z): la vista clona las del propio coche cuando las tiene."""
    r, w = 0.33, 0.36
    k.lathe("tyre", (0, 0, w / 2), (0, 0, -1), [(0, 0.22), (0, r - 0.045), (0.012, r - 0.018), (0.035, r), (w - 0.035, r), (w - 0.012, r - 0.018), (w, r - 0.045), (w, 0.22)], 48, hollow=True)
    for z in (w / 2 + 0.0015, -w / 2 - 0.0005):
        k.lathe("tyre_band", (0, 0, z), (0, 0, -1), [(0, 0.262), (0, 0.282), (0.001, 0.282), (0.001, 0.262)], 48, hollow=True)
    k.lathe("rim", (0, 0, w / 2 - 0.01), (0, 0, -1), [(0, 0.222), (0.05, 0.2), (0.28, 0.2), (w - 0.02, 0.222), (w - 0.02, 0.212), (0.28, 0.19), (0.05, 0.19), (0, 0.212)], 40, hollow=True)
    for z, d in ((w / 2 - 0.05, 1), (-w / 2 + 0.05, -1)):
        for a in range(10):
            t = a * math.pi / 5
            k.box("rim", (0.18, 0.026, 0.02), (0.11 * math.cos(t), 0.11 * math.sin(t), z), 0.005, (0, 0, math.degrees(t)))
        k.lathe("tool_gold", (0, 0, z), (0, 0, d), [(0, 0.042), (0.03, 0.042), (0.032, 0.03), (0.045, 0.026)], 6)


TOOLS = {
    "gun": gun, "gunClassic": gun_classic, "jackFront": jack_front, "jackLever": jack_lever, "jackSide": jack_side, "lollipop": lollipop, "lightsPod": lights,
    "refuelNozzle": nozzle, "refuelNozzleEarly": nozzle_early, "fuelRig": fuel_rig, "fuelKeg": keg, "extinguisher": extinguisher, "extinguisherLance": lance,
    "fireBoard": board, "airBottles": bottles, "noseStand": nose_stand, "wheelRack": wheel_rack, "coolingFan": fan, "toolCabinet": cabinet, "wheel": wheel,
}


def build(tool, path):
    kit = Kit()
    TOOLS[tool](kit)
    root = bpy.data.objects.new(f"tool_{tool}", None)
    bpy.context.scene.collection.objects.link(root)
    out = [root]
    count = 0
    for name, parts in kit.parts.items():
        if not parts:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for ob in parts:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        ob = parts[0]
        ob.name = ob.data.name = name
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
        ob.parent = root
        out.append(ob)
        count += sum(len(p.vertices) - 2 for p in ob.data.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in out:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_materials="EXPORT", export_extras=True, export_animations=False)
    return count


def main():
    job = json.load(open(script_args()[0], encoding="utf-8"))
    report = {}
    for tool in TOOLS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        file = f"crew-tool-{tool}.glb"
        report[tool] = {"file": file, "triangles": build(tool, os.path.join(job["out"], file))}
    json.dump(report, open(job["toolsReport"], "w", encoding="utf-8"), indent=1)
    log("herramientas", json.dumps({k: v["triangles"] for k, v in report.items()}))


main()
