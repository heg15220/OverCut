"""Parrilla pintada de cada circuito, medida en la malla (RF-3D-03, RF-SIM-10; SRS criterio 7.2).

Uso:
  python tools/assets/extract_grid.py <splineId> [--render] [--sheet]

1. (--render) Blender renderiza desde arriba, con texturas, la recta de salida (blender/render_start_strip.py)
   sobre el GLB preparado (.cache/out/circuits/<id>.glb) y la spline alineada (.cache/splines/<id>.json).
2. La imagen se desenrolla a lo largo de la spline: columnas = metros desde la meta (negativo = antes de la
   línea), filas = desplazamiento lateral (+ = derecha del sentido de carrera, el de three/racingLine.js).
3. Las casillas pintadas son marcas blancas transversales (la raya delantera de cada casilla) a ~8 m de la
   anterior, alternando lado. Se buscan picos de blancura en cada mitad de la pista; se toma la serie
   periódica más larga y se mide: primera casilla (pole), paso entre casillas, lado de la pole y distancia
   lateral de cada columna. La línea de salida es una raya blanca de lado a lado por delante de la pole.
4. Escribe .cache/grid/<id>.grid.json con el resultado y la confianza, y .cache/grid/<id>.unrolled.png con
   las marcas detectadas para revisarlo a ojo. Donde la detección falla, se fija a mano en
   assets.config.json review.grid (build_assets.py la prefiere a la medida).
"""

import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
OUT = CACHE / "grid"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"
STEP = 0.1  # m por píxel del desenrollado
HALF = 15.0  # m a cada lado de la spline


def render(sid):
    OUT.mkdir(parents=True, exist_ok=True)
    subprocess.run([BLENDER, "-b", "--python", str(HERE / "blender" / "render_start_strip.py"), "--",
                    str(CACHE / "out" / "circuits" / f"{sid}.glb"), str(CACHE / "splines" / f"{sid}.json"),
                    str(OUT / f"{sid}.png"), "--from", "-460", "--to", "360"], check=True, capture_output=True)


def frames(points, s_from, s_to):
    """Posición (x, y de Blender) y dirección cada STEP metros de s_from a s_to, en vuelta cerrada."""
    p = np.array([[q[0], -q[2]] for q in points])
    seg = np.linalg.norm(np.roll(p, -1, axis=0) - p, axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1]
    s = np.arange(s_from, s_to, STEP)
    u = np.mod(s, total)
    i = np.clip(np.searchsorted(cum, u, side="right") - 1, 0, len(p) - 1)
    f = (u - cum[i]) / np.maximum(seg[i], 1e-9)
    a, b = p[i], p[(i + 1) % len(p)]
    pos = a + (b - a) * f[:, None]
    d = (b - a) / np.maximum(seg[i], 1e-9)[:, None]
    # Suavizado de la dirección (los puntos van cada 2 m).
    k = 31
    d = np.stack([np.convolve(d[:, j], np.ones(k) / k, mode="same") for j in range(2)], axis=1)
    d /= np.linalg.norm(d, axis=1)[:, None]
    return s, pos, d, total


def unroll(sid):
    frame = json.loads((OUT / f"{sid}.frame.json").read_text())
    img = np.asarray(Image.open(OUT / f"{sid}.png").convert("L"), dtype=np.float32)
    spline = json.loads((CACHE / "splines" / f"{sid}.json").read_text(encoding="utf-8"))
    s, pos, d, total = frames(spline["points"], frame["from"], frame["to"])
    right = np.stack([d[:, 1], -d[:, 0]], axis=1)
    t = np.arange(-HALF, HALF + 1e-9, STEP)
    X = pos[None, :, 0] + right[None, :, 0] * t[:, None]
    Y = pos[None, :, 1] + right[None, :, 1] * t[:, None]
    x0 = frame["centreX"] - frame["scale"] / 2
    y1 = frame["centreY"] + frame["scale"] / 2
    col = np.clip(((X - x0) / frame["mpp"]).astype(int), 0, frame["res"] - 1)
    row = np.clip(((y1 - Y) / frame["mpp"]).astype(int), 0, frame["res"] - 1)
    return s, t, img[row, col], total


def peaks(profile, s, min_gap=3.0):
    """Picos locales de una señal, separados al menos min_gap metros."""
    out = []
    order = np.argsort(-profile)
    taken = np.zeros(len(profile), bool)
    gap = int(min_gap / STEP)
    for i in order:
        if profile[i] <= 0:
            break
        if taken[max(0, i - gap):i + gap + 1].any():
            continue
        taken[i] = True
        out.append((float(s[i]), float(profile[i])))
    return sorted(out)


def series(marks, pitch_lo=14.0, pitch_hi=18.5, tol=1.2):
    """La serie periódica más larga (paso de columna ~16 m) entre unas marcas: [(s, fuerza)]."""
    best = []
    pos = [m[0] for m in marks]
    for i, a in enumerate(pos):
        for b in pos[i + 1:]:
            pitch = b - a
            if not pitch_lo <= pitch <= pitch_hi:
                continue
            run = [a]
            # Hacia atrás (casillas siguientes, s más negativo) y hacia delante.
            for direction in (-1, 1):
                k = 1
                while True:
                    want = (a if direction < 0 else b) + direction * pitch * k
                    near = [p for p in pos if abs(p - want) <= tol]
                    if not near:
                        break
                    run.append(min(near, key=lambda p: abs(p - want)))
                    k += 1
            run = sorted(set(run + [b]))
            if len(run) > len(best):
                best = run
    if len(best) >= 2:
        pitch = float(np.median(np.diff(best)))
    else:
        pitch = None
    return best, pitch


def detect(sid):
    s, t, strip, total = unroll(sid)
    # Blancura relativa al asfalto local (mediana por columna de la franja).
    road = np.median(strip, axis=0)
    white = strip - road[None, :]
    # Contraste por circuito (texturas y luz distintas): la pintura es el ~1 % más brillante.
    white = white * (100.0 / max(8.0, float(np.percentile(white, 99.3))))
    result = {"splineId": sid, "lengthM": total}
    # Bandas de 2 m de ancho cada 0,5 m de través: en cada una, la serie periódica (paso de columna ~16 m)
    # más larga de rayas transversales. Las dos columnas de la parrilla son dos bandas separadas 5-11 m con
    # series desfasadas medio paso (casillas alternas, FIA).
    bands = []
    for centre in np.arange(-13.0, 13.01, 0.5):
        sel = (t >= centre - 1.0) & (t <= centre + 1.0)
        prof = (white[sel] > 45).mean(axis=0)
        floor = max(0.3, 0.5 * float(np.percentile(prof, 99.7)))
        marks = [m for m in peaks(np.where(prof > floor, prof, 0), s) if m[0] < 340]
        run, pitch = series(marks)
        if len(run) >= 3:
            bands.append({"t": float(centre), "run": run, "pitch": pitch})
    best = None
    for i, a in enumerate(bands):
        for b in bands[i + 1:]:
            gap = abs(a["t"] - b["t"])
            if not 5.0 <= gap <= 11.0:
                continue
            pitch = (a["pitch"] + b["pitch"]) / 2
            stagger = (a["run"][-1] - b["run"][-1])
            phase = (stagger % pitch) / pitch
            if abs(phase - 0.5) > 0.12:
                continue
            score = min(len(a["run"]), len(b["run"])) + 0.1 * (len(a["run"]) + len(b["run"]))
            if not best or score > best[0]:
                best = (score, a, b)
    sides = {}
    if best:
        _, a, b = best
        left, right = (a, b) if a["t"] < b["t"] else (b, a)
        for name, band in (("left", left), ("right", right)):
            sides[name] = {"centreM": band["t"], "run": [round(r, 1) for r in band["run"]], "columnPitch": round(band["pitch"], 2)}
        pole_side = max(sides, key=lambda k: sides[k]["run"][-1])
        other = "right" if pole_side == "left" else "left"
        front = sides[pole_side]["run"][-1]
        pitch = (sides["left"]["columnPitch"] + sides["right"]["columnPitch"]) / 4
        stagger = front - sides[other]["run"][-1]
        ok = abs(stagger - pitch) < 1.5
        n = min(len(sides["left"]["run"]), len(sides["right"]["run"]))
        result.update({
            "poleSide": pole_side, "poleMarkM": front, "slotPitchM": round(pitch, 2), "stagger": round(stagger, 2),
            "slots": len(sides["left"]["run"]) + len(sides["right"]["run"]),
            "confidence": "high" if ok and n >= 6 else "medium" if ok and n >= 3 else "low",
        })
        # Refine each column's lateral centre on its own marks.
        for name in sides:
            rows = []
            for m in sides[name]["run"]:
                c = int(round((m - s[0]) / STEP))
                column = white[:, max(0, c - 2):c + 3].max(axis=1)
                lo, hi = sides[name]["centreM"] - 2.5, sides[name]["centreM"] + 2.5
                sel = (t >= lo) & (t <= hi) & (column > 45)
                if sel.any():
                    rows.append((t[sel].min() + t[sel].max()) / 2)
            if rows:
                sides[name]["centreM"] = round(float(np.median(rows)), 2)
        # Start line: a transverse line across both columns a little ahead of the pole box.
        lo_t, hi_t = sides["left"]["centreM"] - 1.5, sides["right"]["centreM"] + 1.5
        full = (white[(t >= lo_t) & (t <= hi_t)] > 45).mean(axis=0)
        ahead = [m[0] for m in peaks(np.where(full > 0.6, full, 0), s, 1.0) if 0.3 < m[0] - front < 20]
        result["startLineM"] = round(min(ahead), 1) if ahead else None
    else:
        result["confidence"] = "none"
    result["sides"] = sides
    result["bands"] = [{"t": b["t"], "n": len(b["run"]), "front": round(b["run"][-1], 1), "pitch": round(b["pitch"], 2)} for b in bands]
    (OUT / f"{sid}.grid.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    sheet(sid, s, t, strip, result)
    return result


def sheet(sid, s, t, strip, result):
    """El desenrollado en franjas de 160 m, con las marcas detectadas, para mirarlo."""
    img = Image.fromarray(np.clip(strip, 0, 255).astype(np.uint8)).convert("RGB")
    draw = ImageDraw.Draw(img)
    x = lambda m: int(round((m - s[0]) / STEP))
    for name, colour in (("left", (255, 60, 60)), ("right", (60, 160, 255))):
        for m in result["sides"].get(name, {}).get("run", []):
            y = 0 if name == "left" else img.height - 12
            draw.rectangle([x(m) - 2, y, x(m) + 2, y + 12], fill=colour)
    for m in [result["startLineM"]] if result.get("startLineM") is not None else []:
        draw.rectangle([x(m) - 1, img.height // 2 - 4, x(m) + 1, img.height // 2 + 4], fill=(0, 255, 0))
    draw.line([x(0), 0, x(0), img.height], fill=(255, 255, 0), width=2)
    chunk = int(160 / STEP)
    parts = [img.crop((i, 0, min(img.width, i + chunk), img.height)) for i in range(0, img.width, chunk)]
    out = Image.new("RGB", (chunk, img.height * len(parts) + 4 * len(parts)), (40, 0, 40))
    for k, part in enumerate(parts):
        out.paste(part, (0, k * (img.height + 4)))
        ImageDraw.Draw(out).text((4, k * (img.height + 4) + 2), f"{s[0] + k * 160:.0f} m", fill=(255, 255, 0))
    out.resize((out.width // 2, out.height // 2)).save(OUT / f"{sid}.unrolled.png")


if __name__ == "__main__":
    sid = sys.argv[1]
    if "--render" in sys.argv:
        render(sid)
    print(json.dumps(detect(sid), indent=1))
