"""Librea de OverCut para el coche de seguridad (RF-3D-02, RF-3D-04, SRS §7.3; ADR-001).

Uso:
  python safety_car_livery.py <texels.npz> <salida.png> [--preview <salida-previa.png>]

Entrada: el mapa de texeles de `blender/safety_car_texels.py` (punto 3D y normal de cada texel). Todo lo demás sale de
`assets.config.json safetyCar` (colores, plano diagonal, logos y textos) y de los ficheros que nombra (logo de OverCut,
Archivo).

La librea se decide en 3D, texel a texel: azul marino delante y dorado detrás de un plano diagonal (como el corte del
logo) con un filete hueso, bajos en tinta, y logos y textos proyectados como pegatinas sobre su cara (capó, maletero,
puertas). El texto cambia de color según el fondo, como en el logo: hueso sobre azul y azul sobre dorado. De la
textura original no se usa nada (ninguna marca puede transparentarse); las caras que miran al suelo salen más oscuras.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
CONFIG = json.loads((HERE / "assets.config.json").read_text(encoding="utf-8"))["safetyCar"]


def cache_dir():
    import os
    return Path(os.environ.get("OVERCUT_ASSETS_CACHE", HERE / ".cache"))


def axis_vec(name):
    sign = -1.0 if name.startswith("-") else 1.0
    return sign, "xyz".index(name[-1])


def sample(img, u, v):
    """Bilinear sample of an RGBA float image (H, W, 4) at normalised u (right), v (down) in [0, 1]."""
    h, w = img.shape[:2]
    x = u * (w - 1)
    y = v * (h - 1)
    out = np.stack([ndimage.map_coordinates(img[..., c], [y, x], order=1, mode="constant", cval=0.0) for c in range(img.shape[2])], -1)
    return out


def text_image(text, cfg, height_px=400):
    font = ImageFont.truetype(str(cache_dir() / CONFIG["font"]), height_px)
    try:
        font.set_variation_by_axes([cfg["weight"], cfg["width"]])
    except Exception:
        pass
    tracking = cfg["trackingEm"] * height_px
    widths = [font.getlength(ch) for ch in text]
    total = int(sum(widths) + tracking * (len(text) - 1)) + 8
    ascent, descent = font.getmetrics()
    img = Image.new("L", (total, ascent + descent), 0)
    draw = ImageDraw.Draw(img)
    x = 4
    for ch, w in zip(text, widths):
        draw.text((x, 0), ch, font=font, fill=255)
        x += w + tracking
    box = img.getbbox()
    img = img.crop(box)
    return np.asarray(img, np.float32)[..., None] / 255.0


def decal_coords(decal, pos, nrm):
    """Normalised (u right, v down) of every texel in the decal's own frame, and the mask of texels it may cover."""
    a = "xyz".index(decal["axis"])
    rs, ri = axis_vec(decal["right"])
    us, ui = axis_vec(decal["up"])
    mask = np.abs(nrm[..., a]) >= decal["minNormal"]
    if "side" in decal:
        mask &= np.sign(nrm[..., a]) == decal["side"]
        mask &= np.sign(pos[..., 0]) == decal["side"]
    else:
        mask &= nrm[..., a] > 0
    for key, (lo, hi) in decal.get("box", {}).items():
        k = "xyz".index(key)
        mask &= (pos[..., k] >= lo) & (pos[..., k] <= hi)
    # The two plane axes besides the projection axis, in (right, up) order.
    cr, cu = decal["centre"]
    return mask, rs * pos[..., ri], us * pos[..., ui], rs * cr if ri != a else cr, us * cu if ui != a else cu


def main():
    args = sys.argv[1:]
    preview = None
    if "--preview" in args:
        k = args.index("--preview")
        preview = args[k + 1]
        args = args[:k] + args[k + 2:]
    texels, out = args
    liv = CONFIG["livery"]
    size = liv["textureSize"]
    col = {k: np.array(v, np.float32) / 255.0 for k, v in liv["colors"].items()}
    data = np.load(texels)
    pos, nrm, hit = data["pos"], data["nrm"], data["hit"] > 0
    assert pos.shape[0] == size, f"texel map is {pos.shape[0]} px, config says {size}"

    # Nothing of the original texture is reused (its marks would show through): the only shading is for the
    # faces turned to the ground (undersides, inner lips), kept darker.
    shade = np.where(nrm[..., 2] < -0.5, 0.45, 1.0).astype(np.float32)

    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    sp = liv["split"]
    d = (y - sp["slope"] * (z - sp["z0"])) - sp["y0"]
    # Distance to the plane measured on the surface across the cut (the plane's normal is (0, 1, -slope)).
    dist = d / np.sqrt(1 + sp["slope"] ** 2)
    gold = dist > 0
    base = np.where(gold[..., None], col["gold"], col["navy"])
    base = np.where((np.abs(dist) < sp["pinM"])[..., None], col["bone"], base)
    base = np.where((z < liv["lowerInkZ"])[..., None], col["ink"], base)
    rgb = base.copy()

    logo = np.asarray(Image.open(ROOT / CONFIG["logo"]).convert("RGBA"), np.float32) / 255.0
    for decal in liv["decals"]:
        mask, r, u, cr, cu = decal_coords(decal, pos, nrm)
        if decal["kind"] == "logo":
            s = decal["sizeM"]
            uu = (r - cr) / s + 0.5
            vv = 0.5 - (u - cu) / s
            inside = mask & (uu >= 0) & (uu <= 1) & (vv >= 0) & (vv <= 1)
            px = sample(logo, uu[inside], vv[inside])
            a = px[:, 3:4]
            rgb[inside] = rgb[inside] * (1 - a) + px[:, :3] * a
        else:
            glyphs = text_image(decal["text"], liv["text"])
            h = decal["heightM"]
            w = h * glyphs.shape[1] / glyphs.shape[0]
            uu = (r - cr) / w + 0.5
            vv = 0.5 - (u - cu) / h
            inside = mask & (uu >= 0) & (uu <= 1) & (vv >= 0) & (vv <= 1)
            a = sample(glyphs, uu[inside], vv[inside])
            # As in the logo: bone on navy, navy on gold.
            ink = np.where(gold[inside][:, None], col["navy"], col["bone"])
            rgb[inside] = rgb[inside] * (1 - a) + ink * a

    rgb = rgb * shade[..., None]
    rgb = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    # Gutter: texels no face uses take the colour of the nearest used one, so mip levels do not bleed grey.
    dist_px, (iy, ix) = ndimage.distance_transform_edt(~hit, return_indices=True)
    filled = rgb[iy, ix]
    near = (~hit) & (dist_px <= liv["gutterPx"])
    rgb = np.where(near[..., None], filled, rgb)
    rgb = np.where(((~hit) & ~near)[..., None], np.array(liv["colors"]["navy"], np.uint8), rgb)
    Image.fromarray(rgb, "RGB").save(out)
    if preview:
        Image.fromarray(rgb, "RGB").resize((1024, 1024), Image.LANCZOS).save(preview)
    print(f"livery: {out} ({size} px), texels painted {int(hit.sum())}")


main()
