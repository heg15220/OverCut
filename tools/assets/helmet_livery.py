"""Textura de librea de un casco a partir de su diseño (RF-3D-02, RF-3D-06, RNF-07, SRS §3.3 / §7.3).

Uso:
  python tools/assets/helmet_livery.py <designs-*.json> <carpeta de salida> [--only <designId>] [--size 1024]

Lee los diseños de data/helmets/designs-*.json (contrato en docs/manager/helmets/DESIGN-SCHEMA.md) y los valores
por defecto de data/helmet-livery.json, y deja <designId>.png en la carpeta de salida. Es determinista: mismos
datos, mismos bytes. Solo dibuja formas geométricas propias (bandas, franjas, estrellas, banderas simplificadas, el
dorsal y el nombre del piloto); nunca logos, marcas ni imágenes de terceros.

Disposición de la textura (la misma UV en todas las carcasas, ver build_helmet.py):
  x = u + 0,5 con u en (-0,5, 0,5]: el frente (u = 0) en el centro, la nuca en los bordes; +u = costado izquierdo.
  y = 1 - v: el cénit arriba (fila 0), el borde inferior abajo.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"


def load_livery():
    livery = json.loads((DATA / "helmet-livery.json").read_text(encoding="utf-8"))
    shells = json.loads((DATA / "helmet-shells.json").read_text(encoding="utf-8"))
    livery["apertureNominal"] = shells["geometry"]["apertureNominal"]
    return livery


def rgb(hex_colour):
    return np.array([int(hex_colour[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255.0


class Canvas:
    """Rejilla de píxeles en coordenadas nominales (u con signo, v) con la métrica de la carcasa."""

    def __init__(self, livery, size):
        self.livery = livery
        self.size = size
        x = (np.arange(size, dtype=np.float64) + 0.5) / size
        self.u = np.broadcast_to(x - 0.5, (size, size))          # columnas
        self.v = np.broadcast_to((1.0 - x)[:, None], (size, size))  # filas: fila 0 = cénit
        self.au = np.abs(self.u)
        metric = livery["metric"]
        self.u_to_v = metric["uToV"]
        self.polar_from = metric["polarFrom"]
        table = metric["circumference"]
        self._circ = (np.linspace(0.0, 1.0, len(table)), np.array(table, dtype=np.float64))
        self.image = np.zeros((size, size, 3), dtype=np.float32)
        self.last_mask = None
        r = 1.0 - self.v
        self.px, self.py = r * np.sin(2 * np.pi * self.u), r * np.cos(2 * np.pi * self.u)

    def circ(self, v):
        c = np.interp(v, *self._circ)
        return np.maximum(c, 0.05)

    # -- zonas -------------------------------------------------------------------------------------
    def zone_mask(self, zone, mirror=True):
        spec = self.livery["zones"][zone]
        (u0, u1), (v0, v1) = spec["u"], spec["v"]
        mask = (self.au >= u0) & (self.au <= u1) & (self.v >= v0) & (self.v <= v1)
        if zone == "side" and not mirror:
            mask &= self.u > 0
        return mask

    # -- coordenadas locales -------------------------------------------------------------------------
    def local(self, ua, va, side=1, glyph=False):
        """(E, N) en unidades de v alrededor del ancla (ua, va).

        E crece hacia atrás en el costado izquierdo; en el derecho (side = -1) se refleja para que la forma sea
        simétrica, salvo `glyph` (texto y dorsal), que siempre se lee de izquierda a derecha desde fuera.
        Por encima de polarFrom se usa la proyección cenital, sin el estiramiento de la UV cerca del cénit.
        """
        if va >= self.polar_from:
            X, Y = self.px, self.py
            ra = 1.0 - va
            ax, ay = ra * math.sin(2 * math.pi * ua), ra * math.cos(2 * math.pi * ua)
            if ra > 1e-4:
                nx, ny = -ax / ra, -ay / ra        # norte: hacia el cénit
            else:
                nx, ny = 0.0, 1.0                  # en el cénit: norte hacia el frente (se lee desde detrás)
            ex, ey = -ny, nx                       # este: sentido de u creciente
            dx, dy = X - ax, Y - ay
            E, N = dx * ex + dy * ey, dx * nx + dy * ny
        else:
            du = (self.u - ua + 0.5) % 1.0 - 0.5
            E = du * self.u_to_v * self.circ(va)
            N = self.v - va
        if side < 0 and not glyph:
            E = -E
        return E, N

    def u_span(self, length_u, va):
        """Una fracción de vuelta en unidades de v a la altura va."""
        return length_u * self.u_to_v * self.circ(va)

    # -- pintura -----------------------------------------------------------------------------------
    def paint(self, mask, colour):
        mask = np.asarray(mask, dtype=bool)
        self.image[mask] = rgb(colour)            # bordes duros; el antialias sale del sobremuestreo
        self.last_mask = mask

    def fill(self, colour):
        self.image[:] = rgb(colour)


# ---------------------------------------------------------------------------------------------- formas

def in_polygon(E, N, points):
    """Punto en polígono (par-impar) vectorizado."""
    inside = np.zeros(E.shape, dtype=bool)
    n = len(points)
    for i in range(n):
        x1, y1 = points[i]
        x2, y2 = points[(i + 1) % n]
        cond = (y1 > N) != (y2 > N)
        with np.errstate(divide="ignore", invalid="ignore"):
            xi = (x2 - x1) * (N - y1) / (y2 - y1 + 1e-12) + x1
        inside ^= cond & (E < xi)
    return inside


def star_points(radius, inner=0.42, rotation=0.0):
    pts = []
    for k in range(10):
        r = radius if k % 2 == 0 else radius * inner
        a = rotation + k * math.pi / 5
        pts.append((r * math.sin(a), r * math.cos(a)))
    return pts


def segment_distance(E, N, a, b):
    ax, ay = a
    bx, by = b
    vx, vy = bx - ax, by - ay
    t = np.clip(((E - ax) * vx + (N - ay) * vy) / (vx * vx + vy * vy + 1e-12), 0, 1)
    return np.hypot(E - (ax + t * vx), N - (ay + t * vy))


_FONT_CACHE = {}


def glyph_image(text, stroke):
    key = (text, stroke)
    if key not in _FONT_CACHE:
        font = ImageFont.load_default(size=160)
        width = int(round(stroke * 160))
        box = font.getbbox(text, stroke_width=width)
        img = Image.new("L", (box[2] - box[0] + 8, box[3] - box[1] + 8), 0)
        ImageDraw.Draw(img).text((4 - box[0], 4 - box[1]), text, font=font, fill=255, stroke_width=width, stroke_fill=255)
        _FONT_CACHE[key] = np.asarray(img, dtype=np.float32) / 255.0
    return _FONT_CACHE[key]


def glyph_mask(E, N, text, height, stroke):
    img = glyph_image(text, stroke)
    gh, gw = img.shape
    width = height * gw / gh
    gx = (E + width / 2) / width * gw
    gy = (height / 2 - N) / height * gh
    inside = (gx >= 0) & (gx < gw) & (gy >= 0) & (gy < gh)
    out = np.zeros(E.shape, dtype=np.float32)
    out[inside] = img[gy[inside].astype(int), gx[inside].astype(int)]
    return out > 0.5


def flag_mask_colours(fx, fy, spec):
    """Lista de (máscara, color) de una bandera simplificada; fx del asta (0) al vuelo (1), fy de arriba (0) abajo (1)."""
    out = []
    inside = (fx >= 0) & (fx <= 1) & (fy >= 0) & (fy <= 1)
    for key in ("h", "v"):
        if key in spec:
            colours = spec[key]
            weights = np.array(spec.get("weights", [1] * len(colours)), dtype=np.float64)
            edges = np.concatenate([[0], np.cumsum(weights) / weights.sum()])
            coord = fy if key == "h" else fx
            for i, colour in enumerate(colours):
                out.append((inside & (coord >= edges[i]) & (coord <= edges[i + 1]), colour))
    aspect = 1.5
    if "cross" in spec:
        c = spec["cross"]
        out.append((inside, c["field"]))
        cx = 0.5 if c.get("centred") else 0.36
        if c.get("centred"):
            arm, bar = 0.3, 0.1
            out.append((inside & (np.abs(fx - cx) * aspect < bar) & (np.abs(fy - 0.5) < arm), c["cross"]))
            out.append((inside & (np.abs(fy - 0.5) < bar) & (np.abs(fx - cx) * aspect < arm), c["cross"]))
        else:
            bar = 0.11
            out.append((inside & ((np.abs(fx - cx) * aspect < bar) | (np.abs(fy - 0.5) < bar)), c["cross"]))
            if "inner" in c:
                out.append((inside & ((np.abs(fx - cx) * aspect < bar / 2) | (np.abs(fy - 0.5) < bar / 2)), c["inner"]))
    if "rhombus" in spec:
        r = spec["rhombus"]
        out.append((inside, r["field"]))
        out.append((inside & (np.abs(fx - 0.5) / 0.42 + np.abs(fy - 0.5) / 0.4 <= 1), r["rhombus"]))
        out.append((inside & (np.hypot((fx - 0.5) * aspect, fy - 0.5) < 0.22), r["disc"]))
    if "union" in spec:
        out += union_jack(fx, fy, inside, spec["union"], aspect)
    if "canton" in spec:
        c = spec["canton"]
        out.append((inside, c["field"]))
        if c.get("union"):
            out += union_jack(fx * 2, fy * 2, inside & (fx <= 0.5) & (fy <= 0.5), {"field": c["field"], "white": "#FFFFFF", "red": "#C8102E"}, aspect)
        for (px, py) in ((0.25, 0.75), (0.75, 0.25), (0.62, 0.5), (0.85, 0.45), (0.75, 0.8)):
            out.append((inside & (np.hypot((fx - px) * aspect, fy - py) < 0.055), c["dots"]))
    if "box" in spec:
        b = spec["box"]
        out.append((inside & (fx <= b["w"]) & (fy <= b["h"]), b["color"]))
    if "triangle" in spec:
        out.append((inside & (fx <= 0.4 * (1 - np.abs(fy - 0.5) * 2)), spec["triangle"]))
    if "disc" in spec:
        d = spec["disc"]
        px, py = d.get("at", [0.5, 0.5])
        out.append((inside & (np.hypot((fx - px) * aspect, fy - py) < d["r"]), d["color"]))
    return out


def union_jack(fx, fy, inside, c, aspect):
    out = [(inside, c["field"])]
    X, Y = (fx - 0.5) * aspect, fy - 0.5
    d1 = np.abs(X * 0.5 - Y * 0.75) / math.hypot(0.5, 0.75)
    d2 = np.abs(X * 0.5 + Y * 0.75) / math.hypot(0.5, 0.75)
    out.append((inside & ((d1 < 0.1) | (d2 < 0.1)), c["white"]))
    out.append((inside & ((d1 < 0.035) | (d2 < 0.035)), c["red"]))
    out.append((inside & ((np.abs(X) < 0.17) | (np.abs(Y) < 0.17)), c["white"]))
    out.append((inside & ((np.abs(X) < 0.1) | (np.abs(Y) < 0.1)), c["red"]))
    return out


# ---------------------------------------------------------------------------------------------- capas

def anchors(canvas, layer, params, zone):
    """Ancla(s) (u, lado) de una capa: dos en un costado con mirror, una en el resto."""
    spec = canvas.livery["zones"][zone]
    ua = params.get("u", spec["anchorU"])
    if zone == "side" and params.get("mirror", True):
        return [(ua, 1), (-ua, -1)]
    if zone in ("all", "visor-rim", "crown", "top") and params.get("mirror", False) and 0 < ua < 0.5:
        return [(ua, 1), (-ua, -1)]
    return [(ua, 1)]


def draw_layer(canvas, design, layer, index):
    livery = canvas.livery
    kind = layer["type"]
    zone = layer.get("zone", "all")
    params = dict(livery["defaults"].get(kind, {}))
    params.update(layer.get("params", {}))
    mirror = params.get("mirror", True)
    zmask = canvas.zone_mask(zone, mirror)
    colour = layer["color"]
    colour2 = layer.get("color2")
    v, au = canvas.v, canvas.au
    ow = livery["outlineWidth"]

    if kind in ("band", "ring"):
        pos, width = params["position"], params["width"]
        half = width / 2
        edge = np.abs(v - pos)
        if params.get("serrated"):
            teeth = np.abs(((canvas.u * 48) % 1.0) - 0.5) * 2  # 0..1
            edge = edge - teeth * min(half * 0.6, 0.02) * (v < pos) - teeth * min(half * 0.6, 0.02) * (v >= pos)
        if colour2:
            canvas.paint(zmask & (edge <= half + ow), colour2)
        canvas.paint(zmask & (edge <= half), colour)
        return

    if kind == "stripe":
        pos, width = params["position"], params["width"]
        count, spacing = int(params.get("count", 1)), params.get("spacing", 0.03)
        slope = math.tan(math.radians(params.get("angle", 0)))
        length = params.get("length")
        start = params.get("u", livery["sideStart"] if zone == "side" else livery["zones"][zone]["u"][0])
        total = np.zeros(v.shape, dtype=bool)
        for i in range(count):
            centre = pos + (i - (count - 1) / 2) * spacing
            b = au - start                               # fracción de vuelta hacia atrás desde el inicio
            line = centre + slope * b * canvas.u_to_v * canvas.circ(centre)
            m = np.abs(v - line) <= width / 2
            if length is not None:
                m &= (b >= 0) & (b <= length)
            total |= m
        if zone == "side" and not mirror:
            total &= canvas.u > 0
        if colour2:
            dil = dilate(total, ow, canvas.size)
            canvas.paint(zmask & dil, colour2)
        canvas.paint(zmask & total, colour)
        return

    if kind == "crown":
        threshold = params["position"] if "position" in layer.get("params", {}) or "size" not in layer.get("params", {}) else 1 - params["size"]
        canvas.paint(zmask & (v >= threshold), colour)
        return

    if kind == "halo":
        ap = livery["apertureNominal"]
        w = params["width"]
        wu = w / (canvas.u_to_v * canvas.circ(0.5))
        outer = (au <= ap["uHalf"] + wu) & (v >= ap["vBottom"] - w) & (v <= ap["vTop"] + w)
        inner = (au <= ap["uHalf"]) & (v >= ap["vBottom"]) & (v <= ap["vTop"])
        canvas.paint(zmask & outer & ~inner, colour)
        return

    if kind == "split":
        a = math.radians(params.get("angle", 0))
        d = math.cos(a) * (v - params["position"]) + math.sin(a) * (au - params["position"] * 0.5) * canvas.u_to_v
        canvas.paint(zmask & (d >= 0), colour)
        return

    if kind == "fade":
        spec = livery["zones"][zone]
        vertical = abs(params.get("angle", 0)) < 45
        lo, hi = (spec["v"] if vertical else spec["u"])
        t = np.clip(((v if vertical else au) - lo) / max(hi - lo, 1e-6), 0, 1)[..., None]
        c0 = rgb(colour) if colour2 else rgb(design["base"])
        c1 = rgb(colour2) if colour2 else rgb(colour)
        grad = c0 * (1 - t) + c1 * t
        m = zmask[..., None].astype(np.float32)
        canvas.image = canvas.image * (1 - m) + grad * m
        canvas.last_mask = zmask
        return

    if kind == "checker":
        size = params["size"]
        # Columnas rectas en la UV (perímetro de la mitad de la zona): un damero alineado, sin ondas.
        spec = livery["zones"][zone]
        E = canvas.u * canvas.u_to_v * float(canvas.circ(sum(spec["v"]) / 2))
        parity = (np.floor(E / size) + np.floor(v / size)) % 2 == 0
        canvas.paint(zmask & parity, colour)
        if colour2:
            canvas.paint(zmask & ~parity, colour2)
        canvas.last_mask = zmask
        return

    if kind == "flame":
        pos, width, length, count = params["position"], params["width"], params["length"], int(params["count"])
        start = params.get("u", livery["sideStart"] if zone == "side" else 0.0)
        t = (v - pos) / (width / 2)
        reach = length * np.clip(1 - np.abs(t) ** 1.6, 0, 1) * (0.55 + 0.45 * np.abs(np.cos(count * np.pi * t / 2)))
        m = (np.abs(t) <= 1) & (au >= start - 0.02) & (au <= start + reach)
        if zone == "side" and not mirror:
            m &= canvas.u > 0
        if colour2:
            canvas.paint(zmask & dilate(m, ow, canvas.size), colour2)
        canvas.paint(zmask & m, colour)
        return

    if kind == "outline":
        if canvas.last_mask is not None:
            ring = dilate(canvas.last_mask, params["width"], canvas.size) & ~canvas.last_mask
            canvas.paint(ring, colour)
        return

    # Formas con ancla: se dibujan en coordenadas locales.
    total = np.zeros(v.shape, dtype=bool)
    paints = []
    for ua, side in anchors(canvas, layer, params, zone):
        pos = params.get("position", 0.5)
        if kind in ("star", "stars", "dots"):
            count = 1 if kind == "star" else int(params.get("count", 1))
            size = params.get("size", 0.05)
            spacing = params.get("spacing", 0.06)
            centres = []
            if kind != "star" and zone in ("crown", "top", "all", "visor-rim") and side == 1 and len(anchors(canvas, layer, params, zone)) == 1:
                centres = [((k + 0.5) / count - 0.5, pos) for k in range(count)] if count > 1 else [(ua, pos)]
            else:
                step = spacing / (canvas.u_to_v * canvas.circ(pos))
                for k in range(count):
                    off = (k - (count - 1) / 2) * step
                    centres.append((ua + off * side, pos))
            for (cu, cv) in centres:
                E, N = canvas.local(cu, cv, side)
                radius = size / 2                    # size = diámetro (relativo a la altura de la carcasa)
                near = (np.abs(E) < radius) & (np.abs(N) < radius)
                if kind == "dots":
                    total |= near & (np.hypot(E, N) <= radius)
                else:
                    idx = np.nonzero(near)
                    total[idx] |= in_polygon(E[idx], N[idx], star_points(radius))
            continue
        E, N = canvas.local(ua, pos, side, glyph=kind in ("number", "text"))
        if kind == "chevron":
            length, half = params["length"], math.radians(params["angle"]) / 2
            L = canvas.u_span(length, pos)
            tip = (-L / 2, 0.0)
            a = (tip[0] + L * math.cos(half), L * math.sin(half))
            b = (tip[0] + L * math.cos(half), -L * math.sin(half))
            w = params["width"] / 2
            total |= (segment_distance(E, N, tip, a) <= w) | (segment_distance(E, N, tip, b) <= w)
        elif kind == "arrow":
            L = canvas.u_span(params["length"], pos)
            h = params["width"] / 2
            total |= in_polygon(E, N, [(-L / 2, 0.0), (L / 2, h), (L / 2 * 0.6, 0.0), (L / 2, -h)])
        elif kind == "panel":
            if "size" in layer.get("params", {}):
                hw = hh = params["size"] / 2
            else:
                hw, hh = canvas.u_span(params["length"], pos) / 2, params["width"] / 2
            r = 0.15 * min(hw, hh)
            dx, dy = np.maximum(np.abs(E) - (hw - r), 0), np.maximum(np.abs(N) - (hh - r), 0)
            total |= np.hypot(dx, dy) <= r
        elif kind == "flag":
            if "angle" in layer.get("params", {}):
                # Bandera girada (p. ej. 90 = franjas de delante atrás por lo alto): `length` va en unidades de v
                # como `width`, porque cerca del cénit una fracción de vuelta no mide nada.
                t = math.radians(params["angle"])
                E, N = E * math.cos(t) + N * math.sin(t), -E * math.sin(t) + N * math.cos(t)
                hw, hh = params["length"] / 2, params["width"] / 2
            else:
                hw, hh = canvas.u_span(params["length"], pos) / 2, params["width"] / 2
            spec = livery["flags"].get(params["country"])
            fx, fy = (E + hw) / (2 * hw), (hh - N) / (2 * hh)
            if spec is None:
                paints.append(((fx >= 0) & (fx <= 1) & (fy >= 0) & (fy <= 1), colour))
            else:
                paints += flag_mask_colours(fx, fy, spec)
        elif kind in ("number", "text"):
            text = str(params["value"])
            total |= glyph_mask(E, N, text, params["size"], livery["font"]["stroke"])
    if kind == "flag":
        union = np.zeros(v.shape, dtype=bool)
        for mask, c in paints:
            canvas.paint(zmask & mask, c)
            union |= mask
        canvas.last_mask = zmask & union
        return
    if colour2 and kind not in ("number", "text"):
        canvas.paint(zmask & dilate(total, ow, canvas.size), colour2)
    elif colour2:
        canvas.paint(zmask & dilate(total, ow * 0.6, canvas.size), colour2)
    canvas.paint(zmask & total, colour)


def dilate(mask, width_v, size):
    px = max(1, int(round(width_v * size)))
    k = 2 * px + 1
    img = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.MaxFilter(min(k, 31))), dtype=np.uint8) > 127


def render(design, livery, size):
    ss = livery["texture"]["supersample"]
    canvas = Canvas(livery, size * ss)
    canvas.fill(design["base"])
    for index, layer in enumerate(design.get("layers", [])):
        draw_layer(canvas, design, layer, index)
    if design.get("chin"):
        canvas.paint(canvas.zone_mask("chin"), design["chin"])
    img = Image.fromarray(np.clip(canvas.image * 255 + 0.5, 0, 255).astype(np.uint8), "RGB")
    if ss > 1:
        img = img.resize((size, size), Image.Resampling.BOX)
    return img


def iter_designs(paths, only=None):
    for path in paths:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        for driver in data["drivers"]:
            for design in driver["designs"]:
                if only and design["id"] not in only:
                    continue
                yield driver, design


def main():
    args = sys.argv[1:]
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    size = int(args[args.index("--size") + 1]) if "--size" in args else None
    positional = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or not args[i - 1].startswith("--"))]
    source, out = positional[0], Path(positional[1])
    out.mkdir(parents=True, exist_ok=True)
    livery = load_livery()
    size = size or livery["texture"]["size"]
    for _driver, design in iter_designs([source], only):
        render(design, livery, size).save(out / f"{design['id']}.png", optimize=True)
        print(design["id"])


if __name__ == "__main__":
    main()
