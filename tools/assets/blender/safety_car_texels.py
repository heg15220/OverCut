"""Mapa de texeles de la pintura del coche de seguridad (RF-3D-02, RF-3D-04, SRS §7.3; ADR-001).

Uso:
  blender -b --python safety_car_texels.py -- <coche.glb> <salida.npz> [--material carpaint] [--size 1024]

Para cada texel de la textura base del material (por defecto `carpaint`) que cubre alguna cara del modelo guarda su
punto 3D y su normal en el marco del coche (metros, X a la izquierda del coche, Y hacia atrás, Z arriba: el de Blender
al importar el GLB de Sketchfab, morro a -Y) y cuántas caras distintas lo usan con lados opuestos (UV reflejadas).
Con eso `safety_car_livery.py` pinta la librea en 3D (franjas, logos como pegatinas) y la devuelve a la textura sin
adivinar cómo están giradas las islas UV.
"""

import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import import_glb, log, script_args  # noqa: E402


def parse():
    args = script_args()
    options = {"material": "carpaint", "size": 1024}
    i = 2
    while i < len(args):
        if args[i] == "--material":
            options["material"] = args[i + 1]; i += 2
        elif args[i] == "--size":
            options["size"] = int(args[i + 1]); i += 2
        else:
            raise SystemExit(f"opción desconocida {args[i]}")
    return args[0], args[1], options


def main():
    source, out, options = parse()
    size = options["size"]
    meshes = import_glb(source)
    pos = np.zeros((size, size, 3), np.float32)
    nrm = np.zeros((size, size, 3), np.float32)
    hit = np.zeros((size, size), np.int32)
    side = np.zeros((size, size), np.float32)   # signo de X del último que escribió; mezcla = UV compartidas
    mixed = np.zeros((size, size), np.bool_)
    tris = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for ob in meshes:
        slots = [i for i, slot in enumerate(ob.material_slots) if slot.material and slot.material.name.split(".")[0] == options["material"]]
        if not slots:
            continue
        evaluated = ob.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        uv_layer = mesh.uv_layers.active
        if uv_layer is None:
            evaluated.to_mesh_clear()
            continue
        mw = ob.matrix_world
        nw = mw.to_3x3().inverted().transposed()
        verts = np.array([tuple(mw @ v.co) for v in mesh.vertices], np.float64)
        for tri in mesh.loop_triangles:
            if tri.material_index not in slots:
                continue
            tris += 1
            uv = np.array([tuple(uv_layer.data[li].uv) for li in tri.loops], np.float64)
            # glTF/Blender: v hacia arriba; la imagen, fila 0 arriba.
            px = uv[:, 0] * size - 0.5
            py = (1.0 - uv[:, 1]) * size - 0.5
            p3 = verts[list(tri.vertices)]
            n = np.array(tuple((nw @ tri.normal).normalized()), np.float32)
            x0, x1 = int(np.floor(px.min())), int(np.ceil(px.max()))
            y0, y1 = int(np.floor(py.min())), int(np.ceil(py.max()))
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, size - 1), min(y1, size - 1)
            if x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            d = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
            if abs(d) < 1e-12:
                continue
            a = ((py[1] - py[2]) * (gx - px[2]) + (px[2] - px[1]) * (gy - py[2])) / d
            b = ((py[2] - py[0]) * (gx - px[2]) + (px[0] - px[2]) * (gy - py[2])) / d
            c = 1.0 - a - b
            eps = -0.02
            inside = (a >= eps) & (b >= eps) & (c >= eps)
            if not inside.any():
                continue
            ys, xs = gy[inside], gx[inside]
            w = np.stack([a[inside], b[inside], c[inside]], 1)
            pts = w @ p3
            sx = np.sign(np.mean(p3[:, 0])) or 1.0
            prev = hit[ys, xs] > 0
            mixed[ys, xs] |= prev & (side[ys, xs] != sx) & (np.abs(np.mean(p3[:, 0])) > 0.15)
            pos[ys, xs] = pts
            nrm[ys, xs] = n
            hit[ys, xs] += 1
            side[ys, xs] = sx
        evaluated.to_mesh_clear()
    np.savez_compressed(out, pos=pos, nrm=nrm, hit=hit, mixed=mixed)
    log(f"texeles: {int((hit > 0).sum())} de {size * size}, {tris} triángulos, UV compartidas izquierda/derecha: {int(mixed.sum())}")


main()
