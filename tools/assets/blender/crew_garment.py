"""Ropa del mecánico de boxes: mono con pliegues de tela simulada, guantes, botas y cuello (HUD-PIT §6.2 y §11; ADR-001,
RF-SIM-12, RF-STF-07, RF-3D-02, RNF-03, RNF-05). Solo bpy, bmesh y numpy; lo usa build_crew_figure.py.

El mono sale de la piel del humano: se corta en cuello, muñecas y tobillos, se le da la holgura de su zona y se deja caer
con el simulador de tela de Blender sobre el cuerpo, sujeto por cuello, cintura, puños y bajos. Sin aleatoriedad: la misma
entrada da la misma malla (RNF-05). Marco de Blender: X a la derecha de la figura, Y adelante, Z arriba.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def coords(mesh):
    out = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", out)
    return out.reshape(-1, 3)


def set_coords(mesh, co):
    mesh.vertices.foreach_set("co", np.asarray(co, dtype=np.float64).ravel())
    mesh.update()


def normals(mesh):
    out = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("normal", out)
    return out.reshape(-1, 3)


def edges_of(mesh):
    out = np.empty(len(mesh.edges) * 2, dtype=np.int64)
    mesh.edges.foreach_get("vertices", out)
    return out.reshape(-1, 2)


def smooth(co, edges, rounds, factor=0.5, hold=None):
    """Suavizado laplaciano: cada vértice hacia la media de sus vecinos (los de `hold` no se mueven)."""
    count = np.bincount(edges.ravel(), minlength=len(co)).astype(float)
    count[count == 0] = 1
    move = np.ones(len(co)) if hold is None else 1.0 - hold
    for _ in range(rounds):
        acc = np.zeros_like(co)
        np.add.at(acc, edges[:, 0], co[edges[:, 1]])
        np.add.at(acc, edges[:, 1], co[edges[:, 0]])
        co = co + (acc / count[:, None] - co) * factor * move[:, None]
    return co


def smooth_scalar(value, edges, rounds):
    return smooth(np.asarray(value, dtype=float)[:, None], edges, rounds)[:, 0]


def along(co, a, b):
    """Parte del camino (0-1, sin recortar) de cada punto sobre el segmento a-b, y su distancia al eje."""
    a, b = np.asarray(a), np.asarray(b)
    d = b - a
    t = (co - a) @ d / (d @ d)
    return t, np.linalg.norm(co - (a + np.clip(t, 0, 1)[:, None] * d), axis=1)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def new_object(name, verts, faces, materials=()):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    mesh.update()
    for mat in materials:
        mesh.materials.append(mat)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def keep_faces(ob, name, wanted):
    """Copia de `ob` solo con las caras de `wanted` (con sus grupos de vértices)."""
    copy = ob.copy()
    copy.data = ob.data.copy()
    copy.name = copy.data.name = name
    bpy.context.scene.collection.objects.link(copy)
    bm = bmesh.new()
    bm.from_mesh(copy.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not wanted[f.index]], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    # Un corte por caras deja dientes: fuera las caras que solo cuelgan de una arista.
    for _ in range(3):
        ears = [f for f in bm.faces if sum(1 for e in f.edges if e.is_boundary) >= len(f.edges) - 1]
        if not ears:
            break
        bmesh.ops.delete(bm, geom=ears, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(copy.data)
    bm.free()
    copy.data.update()
    return copy


def subdivide(ob, levels):
    mod = ob.modifiers.new("sub", "SUBSURF")
    mod.levels = mod.render_levels = levels
    mod.boundary_smooth = "ALL"
    apply(ob, "sub")


def apply(ob, name):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=name)


def tree_of(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def push_out(co, tree, gap):
    """Saca de `tree` los puntos que quedan dentro o a menos de `gap` de su superficie."""
    out = co.copy()
    for k in range(len(co)):
        hit, normal, _face, _dist = tree.find_nearest(Vector(co[k]))
        if hit is None:
            continue
        depth = (Vector(co[k]) - hit).dot(normal)
        need = gap if np.isscalar(gap) else gap[k]
        if depth < need:
            out[k] = np.asarray(hit + normal * need)
    return out


def boundary_loops(mesh):
    """Bucles de borde de una malla, como listas ordenadas de índices."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    todo = {e.index for e in bm.edges if e.is_boundary}
    bm.edges.ensure_lookup_table()
    loops = []
    while todo:
        edge = bm.edges[min(todo)]
        todo.discard(edge.index)
        start, here = edge.verts[0], edge.verts[1]
        loop = [start.index]
        while here != start:
            loop.append(here.index)
            step = next((e for e in here.link_edges if e.index in todo), None)
            if step is None:
                break
            todo.discard(step.index)
            here = step.other_vert(here)
        loops.append(loop)
    bm.free()
    return loops


# ------------------------------------------------------------------------------------------------ mono

def drape(suit, body, joints, spec):
    """El mono `suit` (piel cortada y subdividida) con su holgura y caído con el simulador de tela. Devuelve las zonas."""
    mesh = suit.data
    co = coords(mesh)
    ed = edges_of(mesh)
    rest = co.copy()
    waist_z = joints["pelvis"][2] + spec["waistAbovePelvisM"]
    neck_z = joints["head"][2]
    # Zonas: brazo y pierna con su avance del nacimiento a la muñeca o el tobillo.
    arm = np.zeros(len(co))
    arm_way = np.zeros(len(co))
    leg = np.zeros(len(co))
    leg_way = np.zeros(len(co))
    for s in ("L", "R"):
        t1, d1 = along(co, joints[f"upperArm.{s}"], joints[f"foreArm.{s}"])
        t2, d2 = along(co, joints[f"foreArm.{s}"], joints[f"hand.{s}"])
        near = np.minimum(d1, d2) < 0.12
        mine = near & (t1 > 0.12) & (co[:, 0] * (1 if s == "R" else -1) > 0.1)
        way = np.where(t2 > 0, 0.5 + 0.5 * np.clip(t2, 0, 1), 0.5 * np.clip(t1, 0, 1))
        arm[mine] = 1
        arm_way[mine] = way[mine]
        t3, _ = along(co, joints[f"thigh.{s}"], joints[f"shin.{s}"])
        t4, _ = along(co, joints[f"shin.{s}"], joints[f"foot.{s}"])
        mine = (co[:, 2] < joints[f"thigh.{s}"][2] - 0.02) & (co[:, 0] * (1 if s == "R" else -1) > 0) & (arm < 0.5)
        way = np.where(t4 > 0, 0.5 + 0.5 * np.clip(t4, 0, 1), 0.5 * np.clip(t3, 0, 1))
        leg[mine] = 1
        leg_way[mine] = way[mine]
    loose = np.full(len(co), spec["looseM"]["torso"])
    loose = np.where(arm > 0.5, spec["looseM"]["arm"], loose)
    loose = np.where(leg > 0.5, spec["looseM"]["leg"], loose)
    snug = lambda distance, width: 1 - ease(np.abs(distance) / width)   # noqa: E731
    belt = np.where((arm < 0.5), snug(co[:, 2] - waist_z, spec["beltM"]), 0)
    collar = np.where((arm < 0.5) & (co[:, 2] > neck_z - 0.08), ease((co[:, 2] - (neck_z - 0.05)) / 0.05), 0)
    cuff = np.where(arm > 0.5, ease((arm_way - 0.93) / 0.05), 0)
    hem = np.where(leg > 0.5, ease((leg_way - 0.93) / 0.05), 0)
    hold = np.clip(np.maximum.reduce([belt, collar, cuff, hem]), 0, 1)
    loose = loose * (1 - 0.75 * np.maximum(belt, collar)) * (1 - 0.6 * cuff)
    loose = smooth_scalar(loose, ed, 12)
    # Anatomía fuera: la tela puentea los huecos de la espalda, las nalgas y la entrepierna.
    base = smooth(co, ed, spec["smoothRounds"], 0.6, hold=hold * 0.6)
    set_coords(mesh, base)
    co = base + normals(mesh) * loose[:, None]
    # El bajo cae recto por fuera de la bota.
    for s in ("L", "R"):
        axis = np.asarray(joints[f"foot.{s}"])
        mine = (leg > 0.5) & (rest[:, 0] * (1 if s == "R" else -1) > 0) & (leg_way > 0.72)
        flat = co[mine] - np.array([axis[0], axis[1] + spec["hemForwardM"], 0])
        flat[:, 2] = 0
        radius = np.linalg.norm(flat, axis=1)
        want = np.maximum(radius, spec["hemRadiusM"] * ease((leg_way[mine] - 0.72) / 0.2))
        co[mine] += flat / np.maximum(radius, 1e-6)[:, None] * (want - radius)[:, None]
    set_coords(mesh, push_out(co, tree_of(body), 0.004))

    group = suit.vertex_groups.new(name="pin")
    for k in np.nonzero(hold > 0.02)[0]:
        group.add([int(k)], float(hold[k]), "REPLACE")
    solid = body.modifiers.new("col", "COLLISION")
    body.collision.thickness_outer = 0.003
    body.collision.cloth_friction = spec["friction"]
    body.collision.damping = 0.6
    cloth = suit.modifiers.new("cloth", "CLOTH")
    s = cloth.settings
    s.quality = spec["quality"]
    s.mass = spec["massKg"]
    s.air_damping = 2.0
    s.tension_stiffness = s.compression_stiffness = spec["stiffness"]
    s.shear_stiffness = spec["stiffness"] * 0.5
    s.bending_model = "ANGULAR"
    s.bending_stiffness = spec["bending"]
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.bending_damping = 0.6
    s.vertex_group_mass = "pin"
    s.pin_stiffness = 1.0
    # Tela que sobra: cada arista quiere medir más de lo que mide el patrón, y ese sobrante es el pliegue.
    s.shrink_min = -spec["excess"]["body"]
    s.shrink_max = -spec["excess"]["leg"]
    slack = suit.vertex_groups.new(name="slack")
    for k in np.nonzero(leg > 0.5)[0]:
        slack.add([int(k)], 1.0, "REPLACE")
    s.vertex_group_shrink = "slack"
    cloth.collision_settings.use_collision = True
    cloth.collision_settings.distance_min = 0.003
    cloth.collision_settings.collision_quality = 3
    cloth.collision_settings.use_self_collision = False
    cloth.point_cache.frame_start = 1
    cloth.point_cache.frame_end = spec["frames"]
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, spec["frames"]
    for frame in range(1, spec["frames"] + 1):
        scene.frame_set(frame)
    settled = suit.evaluated_get(bpy.context.evaluated_depsgraph_get())
    done = coords(settled.to_mesh()).copy()
    settled.to_mesh_clear()
    suit.modifiers.remove(cloth)
    body.modifiers.remove(solid)
    scene.frame_set(1)
    if not np.isfinite(done).all() or np.abs(done - co).max() > 0.3:
        raise SystemExit(f"la tela del mono no se asentó ({np.abs(done - co).max():.2f} m)")
    done = smooth(done, ed, spec["settleRounds"], 0.4)
    set_coords(mesh, push_out(done, tree_of(body), 0.004))
    print(f"mono: {len(done)} vértices, tela movida {np.linalg.norm(done - co, axis=1).mean() * 1000:.1f} mm de media")
    return {"arm": arm, "armWay": arm_way, "leg": leg, "legWay": leg_way, "rest": rest, "waistZ": waist_z}


# ------------------------------------------------------------------------------------------------ anillos

def hull_ring(points, count, grow, start=(0.0, -1.0)):
    """Contorno convexo de unos puntos 2D, repartido en `count` pasos iguales desde la dirección `start`."""
    pts = np.unique(np.round(points, 6), axis=0)
    pts = pts[np.lexsort((pts[:, 1], pts[:, 0]))]

    def half(seq):
        hull = []
        for p in seq:
            while len(hull) > 1 and np.cross(hull[-1] - hull[-2], p - hull[-2]) <= 0:
                hull.pop()
            hull.append(p)
        return hull[:-1]
    hull = np.array(half(pts) + half(pts[::-1]))
    centre = (hull.min(0) + hull.max(0)) / 2
    nxt = np.roll(hull, -1, axis=0)
    legs = np.linalg.norm(nxt - hull, axis=1)
    total = legs.sum()
    cum = np.concatenate([[0], np.cumsum(legs)])
    dense = np.array([hull[i] + (nxt[i] - hull[i]) * f for i in range(len(hull)) for f in np.linspace(0, 1, 24, endpoint=False)])
    at = np.array([cum[i] + legs[i] * f for i in range(len(hull)) for f in np.linspace(0, 1, 24, endpoint=False)])
    rel = dense - centre
    first = at[np.argmax(rel @ np.asarray(start) - 4 * np.abs(rel @ np.array([start[1], -start[0]])))]

    def sample(s):
        s = s % total
        i = min(np.searchsorted(cum, s, side="right") - 1, len(hull) - 1)
        return hull[i] + (nxt[i] - hull[i]) * ((s - cum[i]) / max(legs[i], 1e-9))
    ring = np.array([sample(first + total * k / count) for k in range(count)])
    ring = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
    tangent = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    outward = np.stack([tangent[:, 1], -tangent[:, 0]], 1)
    outward /= np.maximum(np.linalg.norm(outward, axis=1), 1e-9)[:, None]
    return ring + outward * grow


def loft(rings, cap_low=False, cap_high=False):
    """Malla de cuadriláteros entre anillos del mismo tamaño: (vértices, caras)."""
    n = len(rings[0])
    verts = np.concatenate(rings)
    faces = []
    for r in range(len(rings) - 1):
        for k in range(n):
            a, b = r * n + k, r * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap_low:
        faces.append(tuple(range(n - 1, -1, -1)))
    if cap_high:
        faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return verts, faces


def slice_points(ob, z, side=0):
    """Puntos (x, y) donde las aristas de `ob` cruzan la altura z, de un lado del cuerpo o de los dos."""
    co = coords(ob.data)
    ed = edges_of(ob.data)
    a, b = co[ed[:, 0]], co[ed[:, 1]]
    cross = (a[:, 2] - z) * (b[:, 2] - z) < 0
    a, b = a[cross], b[cross]
    t = ((z - a[:, 2]) / (b[:, 2] - a[:, 2]))[:, None]
    p = (a + (b - a) * t)[:, :2]
    return p[p[:, 0] * side > 0] if side else p


def boot(body, side, joints, spec, around, name, material):
    """Bota de boxes de un pie: el contorno del pie por alturas, con suela de goma, puntera y caña."""
    ankle = np.asarray(joints[f"foot.{'R' if side > 0 else 'L'}"])
    rings = []
    for z, cut, grow in spec["levels"]:
        points = slice_points(body, cut, side)
        ring = hull_ring(points, around, grow)
        rings.append(np.column_stack([ring, np.full(around, z)]))
    # Remate de la suela y del borde de la caña hacia dentro.
    low = rings[0].copy()
    low[:, :2] = low[:, :2].mean(0) + (low[:, :2] - low[:, :2].mean(0)) * 0.93
    top = rings[-1].copy()
    top[:, :2] = ankle[:2] + (top[:, :2] - ankle[:2]) * 0.82
    top[:, 2] -= 0.012
    verts, faces = loft([low, *rings, top], cap_low=True)
    return new_object(name, verts, faces, [material])


def collar(suit, joints, spec, name, material):
    """Cuello alto del mono: del borde de la tela hacia arriba, con grosor y vuelta por dentro."""
    neck = np.asarray(joints["head"])
    co = coords(suit.data)
    loops = boundary_loops(suit.data)
    loop = max(loops, key=lambda ids: co[ids][:, 2].mean())
    rim = co[loop]
    centre = rim.mean(0)
    angle = np.arctan2(rim[:, 0] - centre[0], rim[:, 1] - centre[1])
    order = np.argsort(angle)
    n = spec["around"]
    at = np.linspace(-math.pi, math.pi, n, endpoint=False)
    wrap = lambda values: np.interp(at, angle[order], values[order], period=2 * math.pi)   # noqa: E731
    base = np.column_stack([wrap(rim[:, 0]), wrap(rim[:, 1]), wrap(rim[:, 2])])
    rings = []
    axis = np.array([neck[0], neck[1], 0])
    for up, share, out in spec["levels"]:
        ring = base.copy()
        flat = ring - centre
        flat[:, 2] = 0
        radius = np.linalg.norm(flat, axis=1)[:, None]
        goal = centre + (axis - centre) * np.array([1, 1, 0]) * 0.0 + flat / radius * spec["radiusM"]
        ring[:, :2] = (ring + (goal - ring) * share)[:, :2] + (flat / radius)[:, :2] * out
        ring[:, 2] = base[:, 2] * (1 - share) + (centre[2] * share) + up
        rings.append(ring)
    verts, faces = loft(rings)
    # Recorrido en sentido horario visto desde arriba: las caras se vuelven hacia fuera.
    return new_object(name, verts, [tuple(reversed(f)) for f in faces], [material])
