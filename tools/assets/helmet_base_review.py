"""Revisión visual de la base de los cascos (RF-3D-05, RF-3D-06, SRS §6; solo revisión, nada va al juego).

Uso:
  python tools/assets/helmet_base_review.py [--prepare] [--designs <designId>@<época>,...] [--detail <designId>@<época>,...]
                                           [--out <carpeta>]

Con --prepare lanza antes blender/prepare_helmet_base.py. Para cada diseño (por defecto, la muestra de abajo) pinta
su textura de librea con helmet_livery.py, monta el mismo diseño en la carcasa primitiva de esa época
(blender/build_helmet.py con "geometry": "primitive") y en la base nueva (<época>.lod0.blend), renderiza las cuatro vistas
de build_helmet.py en el mismo estudio (blender/review_helmet_base.py) y compone una hoja de contacto por diseño
(filas: primitiva, base nueva y, para Zhou Guanyu, el modelo de origen) y una hoja general, en
tools/assets/.cache/helmet-base/review/.
--detail añade, para esos diseños (y la rejilla de calibración en 2019 y 1993), cinco vistas de cerca sin visera
(costado izquierdo y derecho, nuca, cénit y por debajo) en detail-<diseño>.<época>.png: números e iniciales de los
costados, meridianos rectos en la nuca y caras ocultas por backface culling. Blender corre con --python-exit-code 1:
si un script falla, la revisión se detiene.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"
CACHE = HERE / ".cache" / "helmet-base"
BLENDER = os.environ.get("BLENDER_BIN", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
VIEWS = ["front34", "side", "rear34", "front"]

# Muestra de revisión: el diseño de Zhou Guanyu (se compara con el modelo de origen), Senna con McLaren, Schumacher
# en los 2000, Hamilton 2012, Mansell, un casquete grande (Massa) y al menos un diseño por época.
SAMPLE = ["guanyu-zhou-2@2019", "ayrton-senna-6@1980", "michael-schumacher-2@1997", "michael-schumacher-12@2003",
          "lewis-hamilton-1@2011", "nigel-mansell-2@1980", "nigel-mansell-6@1993", "felipe-massa-3@2011",
          "sebastian-vettel-7@2019"]
SOURCE_DESIGN = "guanyu-zhou-2"
# Diseños con números o iniciales en los costados (la UV fuera de la abertura debe dejarlos rectos y legibles).
DETAIL = ["charles-leclerc-21@2019", "jenson-button-9@2011", "carlos-sainz-jr-10@2019", "esteban-ocon-9@2019",
          "uv-grid@2019", "uv-grid@1993"]
DETAIL_VIEWS = ["side", "right", "rear", "top", "under"]


def designs():
    out = {}
    for path in sorted((DATA / "helmets").glob("designs-*.json")):
        for driver in json.loads(path.read_text(encoding="utf-8"))["drivers"]:
            for design in driver["designs"]:
                out.setdefault(design["id"], design)
    return out


def run_blender(script, *args, log=None):
    cmd = [BLENDER, "-b", "--python-exit-code", "1", "--python", str(HERE / "blender" / script), "--", *map(str, args)]
    with open(log, "w", encoding="utf-8", errors="replace") if log else open(os.devnull, "w") as handle:
        result = subprocess.run(cmd, stdout=handle, stderr=subprocess.STDOUT)
    if result.returncode != 0:
        raise SystemExit(f"falló {script}" + (f" (ver {log})" if log else ""))


def uv_grid(size, nominal):
    """Textura de calibración en coordenadas nominales (x = u + 0,5, y = 1 - v)."""
    img = Image.new("RGB", (size, size), (236, 236, 236))
    draw = ImageDraw.Draw(img)
    bands = [(0.0, 0.35, (150, 190, 230)), (0.6, 0.85, (230, 200, 150)), (0.85, 1.0, (200, 150, 220))]
    for v0, v1, colour in bands:
        draw.rectangle([0, (1 - v1) * size, size, (1 - v0) * size], fill=colour)
    for k in range(21):
        x = k / 20 * size
        w = 3 if k % 5 == 0 else 1
        draw.line([(x, 0), (x, size)], fill=(40, 40, 40), width=w)
        draw.line([(0, x), (size, x)], fill=(40, 40, 40), width=w)
    uh, vb, vt = nominal["uHalf"], nominal["vBottom"], nominal["vTop"]
    draw.rectangle([(0.5 - uh) * size, (1 - vt) * size, (0.5 + uh) * size, (1 - vb) * size], outline=(220, 20, 20), width=6)
    # Costado izquierdo (+u) en verde, derecho en azul, para comprobar el sentido.
    draw.rectangle([0.72 * size, 0.45 * size, 0.78 * size, 0.55 * size], fill=(20, 160, 60))
    draw.rectangle([0.22 * size, 0.45 * size, 0.28 * size, 0.55 * size], fill=(30, 60, 200))
    return img


def sheet(rows, title, path, cell=320, views=VIEWS):
    font = ImageFont.load_default()
    label_w = 150
    img = Image.new("RGB", (label_w + cell * len(views), 28 + cell * len(rows)), (30, 32, 36))
    draw = ImageDraw.Draw(img)
    draw.text((8, 8), title, fill=(235, 235, 235), font=font)
    for r, (label, prefix) in enumerate(rows):
        y = 28 + r * cell
        draw.text((8, y + cell // 2), label, fill=(235, 235, 235), font=font)
        for c, view in enumerate(views):
            p = Path(f"{prefix}.{view}.png")
            if p.exists():
                img.paste(Image.open(p).convert("RGB").resize((cell, cell)), (label_w + c * cell, y))
    img.save(path)
    return path


def main():
    args = sys.argv[1:]
    out = (Path(args[args.index("--out") + 1]) if "--out" in args else CACHE / "review").resolve()
    wanted = args[args.index("--designs") + 1].split(",") if "--designs" in args else SAMPLE
    detail = args[args.index("--detail") + 1].split(",") if "--detail" in args else DETAIL
    out.mkdir(parents=True, exist_ok=True)
    if "--prepare" in args:
        run_blender("prepare_helmet_base.py", "--out", CACHE, log=CACHE / "prepare.log")
    sys.path.insert(0, str(HERE))
    import helmet_livery
    livery = helmet_livery.load_livery()
    all_designs = designs()
    shells = {s["id"]: s for s in json.loads((DATA / "helmet-shells.json").read_text(encoding="utf-8"))["shells"]}
    report = json.loads((CACHE / "report.json").read_text(encoding="utf-8"))
    base_cfg = json.loads((DATA / "helmet-base.json").read_text(encoding="utf-8"))

    old_items, review_items, rows_by = [], [], {}
    # Rejilla de calibración: líneas cada 0,05 en u y v, el rectángulo nominal de la abertura en rojo y las
    # zonas de DESIGN-SCHEMA.md por color; si la UV está bien, el rojo rodea justo la abertura en todas las bases.
    all_designs["uv-grid"] = {"id": "uv-grid", "finish": "matte", "visorTint": "clear", "visorStrip": None}
    for entry in wanted + ["uv-grid@2019", "uv-grid@1980"] + detail:
        design_id, shell_id = entry.split("@")
        if f"{design_id}.{shell_id}" in rows_by:
            continue
        design = all_designs[design_id]
        tex = out / "livery" / f"{design_id}.png"
        tex.parent.mkdir(parents=True, exist_ok=True)
        if design_id == "uv-grid":
            uv_grid(livery["texture"]["size"], livery["apertureNominal"]).save(tex)
        else:
            helmet_livery.render(design, livery, livery["texture"]["size"]).save(tex, optimize=True)
        spec = shells[shell_id]
        strip = design.get("visorStrip") or (livery["parts"]["zylonDefault"] if spec["visor"]["zylonStrip"] else None)
        raw = out / "old" / f"{design_id}.{shell_id}"
        old_items.append({"designId": design_id, "shell": shell_id, "texture": str(tex), "finish": design.get("finish", "gloss"),
                          "visorTint": design.get("visorTint", "clear"), "visorStripColour": strip,
                          "out": {"lod0": f"{raw}.lod0.glb", "lod1": f"{raw}.lod1.glb"}, "thumb": None})
        tag = f"{design_id}.{shell_id}"
        review_items.append({"kind": "glb", "glb": f"{raw}.lod0.glb", "out": str(out / "render" / f"{tag}.old")})
        for lod in ("lod0", "lod1"):
            review_items.append({"kind": "base", "blend": str(CACHE / f"{shell_id}.{lod}.blend"), "texture": str(tex),
                                 "finish": design.get("finish", "gloss"), "visorTint": design.get("visorTint", "clear"),
                                 "visorStrip": strip, "out": str(out / "render" / f"{tag}.new-{lod}")})
        rows = [("primitiva", out / "render" / f"{tag}.old"), ("base lod0", out / "render" / f"{tag}.new-lod0"),
                ("base lod1", out / "render" / f"{tag}.new-lod1")]
        if design_id == SOURCE_DESIGN:
            review_items.append({"kind": "source", "glb": str(ROOT / base_cfg["source"]["cachePath"]), "fit": report["fit"],
                                 "out": str(out / "render" / f"{tag}.source")})
            rows.append(("origen (Zhou)", out / "render" / f"{tag}.source"))
        rows_by[tag] = rows
        if entry in detail:
            review_items.append({"kind": "base", "blend": str(CACHE / f"{shell_id}.lod0.blend"), "texture": str(tex),
                                 "finish": design.get("finish", "gloss"), "visorTint": design.get("visorTint", "clear"),
                                 "visorStrip": strip, "hide": ["visor", "visor_strip", "tear_off"], "views": "detail",
                                 "out": str(out / "render" / f"{tag}.detail")})
            review_items.append({"kind": "glb", "glb": f"{raw}.lod0.glb", "hide": ["visor", "visor_strip"], "views": "detail",
                                 "out": str(out / "render" / f"{tag}.detail-old")})
    # Geometría de cada época sin librea (gris), para ver qué piezas lleva.
    for sid in sorted(shells):
        strip = livery["parts"]["zylonDefault"] if shells[sid]["visor"]["zylonStrip"] else None
        review_items.append({"kind": "base", "blend": str(CACHE / f"{sid}.lod0.blend"), "texture": None,
                             "visorTint": "smoke", "visorStrip": strip, "out": str(out / "render" / f"era-{sid}")})

    job = out / "old-job.json"
    job.write_text(json.dumps({"shells": str(DATA / "helmet-shells.json"), "livery": str(DATA / "helmet-livery.json"),
                               "geometry": "primitive", "thumbSize": 320, "report": str(out / "old-report.json"), "items": old_items}, indent=1), encoding="utf-8")
    run_blender("build_helmet.py", job, log=out / "old.log")
    job = out / "review-job.json"
    job.write_text(json.dumps({"livery": str(DATA / "helmet-livery.json"), "size": 512, "items": review_items}, indent=1), encoding="utf-8")
    run_blender("review_helmet_base.py", job, log=out / "review.log")

    sheets = []
    for tag, rows in rows_by.items():
        sheets.append(sheet(rows, tag, out / f"sheet-{tag}.png"))
    # Hoja general: front34 y side de primitiva y base lod0 de cada diseño.
    cell = 220
    overview = Image.new("RGB", (cell * 4, cell * len(rows_by)), (30, 32, 36))
    draw = ImageDraw.Draw(overview)
    for r, (tag, rows) in enumerate(rows_by.items()):
        for c, (row, view) in enumerate([(0, "front34"), (1, "front34"), (0, "side"), (1, "side")]):
            p = Path(f"{rows[row][1]}.{view}.png")
            if p.exists():
                overview.paste(Image.open(p).convert("RGB").resize((cell, cell)), (c * cell, r * cell))
        draw.text((4, r * cell + 4), tag, fill=(255, 255, 255))
    overview.save(out / "overview.png")
    for entry in detail:
        tag = entry.replace("@", ".")
        rows = [("primitiva", out / "render" / f"{tag}.detail-old"), ("base lod0", out / "render" / f"{tag}.detail")]
        sheets.append(sheet(rows, f"{tag} sin visera", out / f"detail-{tag}.png", views=DETAIL_VIEWS))
    eras = sheet([(f"epoca {sid}", out / "render" / f"era-{sid}") for sid in sorted(shells)],
                 "bases por epoca (lod0, sin librea)", out / "eras.png", cell=300)
    print("\n".join(str(s) for s in sheets + [out / "overview.png", eras]))


if __name__ == "__main__":
    main()
