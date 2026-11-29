"""Parrilla pintada de cada circuito, medida en la malla (RF-3D-03, RF-SIM-10; SRS criterio 7.2).

Uso:
  python tools/assets/extract_grid.py <splineId> [--render] [--sheet]

1. (--render) Blender renderiza desde arriba, con texturas, la recta de salida (blender/render_start_strip.py)
   sobre el GLB preparado (.cache/out/circuits/<id>.glb) y la spline alineada (.cache/splines/<id>.json).
2. La imagen se desenrolla a lo largo de la spline: columnas = metros desde la meta (negativo = antes de la
   línea), filas = desplazamiento lateral (+ = derecha del sentido de carrera, el de three/racingLine.js).
3. Las casillas pintadas son marcas blancas transversales (la raya delantera de cada casilla) a ~8 m de la
   anterior, alternando lado. En cada desplazamiento lateral, un filtro de peine (paso de columna 15-17,5 m,
   comb_bands) da la fase con más pintura frente a las demás: el muro, las líneas continuas y los pianos
   responden igual en todas y se anulan. Se emparejan dos columnas a 3,5-11 m con la cadena más larga de
   marcas que alternan a medio paso (stagger_chain), sin las rayas de lado a lado (salida, meta), y se mide:
   pole (final de la cadena), paso entre casillas, lado de la pole y centro de cada columna (tramo blanco
   continuo de su raya transversal). La línea de salida es una raya de lado a lado poco por delante de la pole.
   --search desde hasta tMin tMax (o review.grid.search) limita el tramo y el lado donde buscar.
4. Escribe .cache/grid/<id>.grid.json con el resultado y la confianza, y .cache/grid/<id>.unrolled.png con
   las marcas detectadas. Es una ayuda: lo que manda es assets.config.json review.grid, revisado a ojo en el
   desenrollado (poleM, slotPitchM, poleColumnM, otherColumnM, startLineM; use: false si las casillas caen
   fuera del asfalto que conoce el motor; status: none si la malla no tiene casillas). build_assets.py
   splines lo copia a data/splines.json grid.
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


def comb_bands(s, t, white, thr=45, half_band=0.6, search=None):
    """Filtro de peine: en cada desplazamiento lateral, la energía de las rayas blancas transversales con paso
    de columna p (15-17,5 m) y fase fija, menos la mediana de las demás fases. Una columna de casillas responde
    en una fase; el muro, las líneas continuas y los pianos (periodo corto) responden igual en todas y se anulan.
    Devuelve, por banda con respuesta clara, las casillas presentes en la racha más larga: [{t, run, pitch}]."""
    search = search or {}
    if search:
        # Con pista, el contraste se mide dentro del tramo buscado (marcas tenues junto a pintura muy blanca).
        box = ((s >= search.get("fromM", s[0])) & (s < search.get("toM", 340)))[None, :] &             ((t >= search.get("tMinM", -15.0)) & (t <= search.get("tMaxM", 15.0)))[:, None]
        white = white * (100.0 / max(8.0, float(np.percentile(white[box], 99.0))))
    B = (white > thr).astype(np.float32)
    rows = int(round(half_band / STEP))
    kern = np.ones(2 * rows + 1) / (2 * rows + 1)
    P = np.apply_along_axis(lambda c: np.convolve(c, kern, mode="same"), 0, B)  # media en ±half_band de través
    search = search or {}
    keep = (s < search.get("toM", 340)) & (s >= search.get("fromM", s[0]))
    t_lo, t_hi = search.get("tMinM", -15.0), search.get("tMaxM", 15.0)
    bin_w = 0.2
    cand = []
    for r in range(rows, len(t) - rows, 2):
        if not t_lo <= t[r] <= t_hi:
            continue
        prof = P[r, keep]
        ss = s[keep]
        best = None
        for p in np.arange(15.0, 17.55, 0.05):
            nb = int(round(p / bin_w))
            idx = (np.mod(ss, p) / bin_w).astype(int) % nb
            fold = np.bincount(idx, weights=prof, minlength=nb)
            fold = fold + np.roll(fold, 1) + np.roll(fold, -1)
            k = int(np.argmax(fold))
            score = float(fold[k] - np.median(fold))
            if not best or score > best[0]:
                best = (score, float(p), (k + 0.5) * bin_w)
        cand.append((best[0], float(t[r]), best[1], best[2], r))
    if not cand:
        return []
    scores = np.array([c[0] for c in cand])
    floor = max(1.0, 0.4 * float(scores.max()))
    bands = []
    for score, tt, p, phase, r in cand:
        if score < floor:
            continue
        # Casillas presentes: raya dentro de ±0,4 m de cada diente del peine.
        prof = P[r]
        a0 = float(s[keep][0])
        teeth = np.arange(phase + p * np.floor((a0 - phase) / p), float(s[keep][-1]), p)
        present = []
        for m in teeth:
            sel = (s >= m - 0.4) & (s <= m + 0.4)
            present.append(sel.any() and float(prof[sel].max()) > 0.3)
        # Racha más larga (se tolera un hueco: una casilla borrada o tapada).
        runs, cur, gaps = [], [], 0
        for m, ok in zip(teeth, present):
            if ok:
                cur.append(float(m)); gaps = 0
            elif cur and gaps == 0:
                gaps = 1
            else:
                if cur: runs.append(cur)
                cur, gaps = [], 0
        if cur:
            runs.append(cur)
        run = max(runs, key=len) if runs else []
        if len(run) >= 3:
            # Posición fina de cada raya: el máximo local cerca del diente.
            fine = []
            for m in run:
                sel = np.where((s >= m - 0.5) & (s <= m + 0.5))[0]
                fine.append(round(float(s[sel[np.argmax(prof[sel])]]), 2))
            bands.append({"t": tt, "run": fine, "pitch": p, "score": score})
    return bands


def stagger_chain(a, b, tol=1.2):
    """La cadena más larga de marcas que alternan de columna a medio paso (parrilla escalonada 1-1):
    [(s, 0 si es de a, 1 si es de b)], de atrás adelante. Descarta lo periódico que no alterna (muro, pianos)."""
    half = (a["pitch"] + b["pitch"]) / 4
    marks = sorted([(m, 0) for m in a["run"]] + [(m, 1) for m in b["run"]])
    best = []
    for i in range(len(marks)):
        chain = [marks[i]]
        while True:
            m, k = chain[-1]
            nxt = [q for q in marks if q[1] != k and abs(q[0] - m - half) <= tol]
            if not nxt:
                break
            chain.append(min(nxt, key=lambda q: abs(q[0] - m - half)))
        if len(chain) > len(best):
            best = chain
    return best


def review_of(sid):
    """review.grid del circuito en assets.config.json: search (tramo y lado donde buscar) o valores fijados."""
    cfg = json.loads((HERE / "assets.config.json").read_text(encoding="utf-8"))
    for c in cfg.get("circuits", []):
        if c.get("splineId") == sid:
            return (c.get("review") or {}).get("grid") or {}
    return {}


def detect(sid, search=None):
    s, t, strip, total = unroll(sid)
    review = review_of(sid)
    if search:
        review = dict(review, search=search)
    # Blancura relativa al asfalto local (mediana por columna de la franja).
    road = np.median(strip, axis=0)
    white = strip - road[None, :]
    # Contraste por circuito (texturas y luz distintas): la pintura es el ~1 % más brillante.
    white = white * (100.0 / max(8.0, float(np.percentile(white, 99.3))))
    result = {"splineId": sid, "lengthM": total}
    # Bandas de 2 m de ancho cada 0,5 m de través: en cada una, la serie periódica (paso de columna ~16 m)
    # más larga de rayas transversales. Las dos columnas de la parrilla son dos bandas separadas 5-11 m con
    # series desfasadas medio paso (casillas alternas, FIA).
    bands = comb_bands(s, t, white, search=review.get("search"))
    best = None
    for i, a in enumerate(bands):
        for b in bands[i + 1:]:
            gap = abs(a["t"] - b["t"])
            if not 3.5 <= gap <= 11.0:
                continue
            chain = stagger_chain(a, b)
            # Fuera las rayas de lado a lado (salida, meta): blancas también entre las dos columnas.
            mid = (a["t"] + b["t"]) / 2
            rows_mid = (t >= mid - 1.0) & (t <= mid + 1.0)
            def across(m):
                sel = (s >= m - 0.25) & (s <= m + 0.25)
                return float((white[rows_mid][:, sel].max(axis=1) > 20).mean()) > 0.5
            while chain and across(chain[-1][0]):
                chain.pop()
            if len(chain) < 4:
                continue
            score = len(chain) - 0.05 * abs(a["t"] + b["t"]) / 2  # a igual cadena, la más centrada en la pista
            if not best or score > best[0]:
                best = (score, dict(a, run=[m for m, k in chain if k == 0]), dict(b, run=[m for m, k in chain if k == 1]))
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
                # El tramo blanco continuo (la raya transversal de la casilla, 1-4 m) más cercano a la banda.
                on = column > 45
                near = np.where(on & (np.abs(t - sides[name]["centreM"]) <= 1.5))[0]
                if not len(near):
                    continue
                k = near[np.argmin(np.abs(t[near] - sides[name]["centreM"]))]
                lo = hi = k
                while lo > 0 and on[lo - 1]:
                    lo -= 1
                while hi < len(t) - 1 and on[hi + 1]:
                    hi += 1
                if 1.0 <= t[hi] - t[lo] <= 4.0:
                    rows.append((t[lo] + t[hi]) / 2)
            if rows:
                sides[name]["centreM"] = round(float(np.median(rows)), 2)
        # Start line: a transverse line across both columns a little ahead of the pole box.
        lo_t, hi_t = sides["left"]["centreM"] - 1.5, sides["right"]["centreM"] + 1.5
        full = (white[(t >= lo_t) & (t <= hi_t)] > 45).mean(axis=0)
        ahead = [m[0] for m in peaks(np.where(full > 0.45, full, 0), s, 1.0) if 0.3 < m[0] - front < 20]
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
    search = None
    if "--search" in sys.argv:
        k = sys.argv.index("--search")
        a, b, lo, hi = (float(v) for v in sys.argv[k + 1:k + 5])
        search = {"fromM": a, "toM": b, "tMinM": lo, "tMaxM": hi}
    print(json.dumps(detect(sid, search), indent=1))
