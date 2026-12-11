"""Puntos leídos en una vista de `blender/pit_grid_view.py` → puntos de control `[s, d]` de review.pit (PISTA-FLUIDA
PF-1; RF-3D-03). Sin Blender.

    python tools/assets/pit_px_to_sd.py <spline alineada.json> <track.json> <vista.panels.json> k:px,py [k:px,py ...]

`k` es el panel (0 = el de arriba), `px, py` el píxel dentro del panel. Imprime la lista `[[s, d], ...]` en el marco de
extract_pitlane.py / review_pitlane.py (s metros desde la meta en el sentido de carrera, d + = izquierda; tramos
enderezados de track.json incluidos) lista para pegar en `assets.config.json review.pit.lane`.
"""
import json
import sys

import numpy as np

STEP = 2.0


def frame(data, track):
    pts = np.array([[x, -z] for x, _, z in data["points"]], dtype=np.float64)
    n = len(pts)
    if track.get("points") and len(track["points"]) * 3 == 2 * n:
        raw = track["points"]
        six = np.array([[raw[k] / 10.0, -raw[k + 1] / 10.0] for k in range(0, len(raw), 2)], dtype=np.float64)
        m6 = len(six)
        pts = np.array([six[(k // 3) % m6] + (six[(k // 3 + 1) % m6] - six[(k // 3) % m6]) * ((k % 3) / 3.0) for k in range(n)])
    ahead = np.roll(pts, -5, axis=0) - np.roll(pts, 5, axis=0)
    tan = ahead / np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
    nrm = np.stack([-tan[:, 1], tan[:, 0]], axis=1)
    return pts, tan, nrm


def to_sd(p, pts, tan, nrm):
    n = len(pts)
    k = int(np.argmin(((pts - p) ** 2).sum(axis=1)))
    rel = p - pts[k]
    s = k * STEP + float(rel @ tan[k])
    if s > n * STEP / 2:
        s -= n * STEP
    return [round(s, 1), round(float(rel @ nrm[k]), 1)]


def main():
    spline, track, panels = (json.load(open(a, encoding="utf-8")) for a in sys.argv[1:4])
    pts, tan, nrm = frame(spline, track)
    out = []
    for spec in sys.argv[4:]:
        k, xy = spec.split(":")
        px, py = (float(v) for v in xy.split(","))
        m = panels[int(k)]
        bx = m["centre"][0] + (px / m["size"] - 0.5) * m["span"]
        by = m["centre"][1] - (py / m["size"] - 0.5) * m["span"]
        out.append(to_sd(np.array([bx, by]), pts, tan, nrm))
    print(json.dumps(out))


if __name__ == "__main__":
    main()
