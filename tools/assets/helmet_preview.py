"""Vista previa aislada de diseños de casco sobre la base de malla (RF-3D-05, RF-3D-06, SRS §6, SRS §3.3/§7.3; solo
revisión: no escribe en public/, ni en el manifiesto, ni en las cachés compartidas).

Uso:
  python tools/assets/helmet_preview.py --drivers-file <json> --out <carpeta>
                                        [--designs id1,id2] [--first-shell | --shell <época>]
                                        [--compare <imagen o carpeta>] [--size 512] [--keep-work]

--drivers-file: JSON con un piloto ({driverId, name, designs}), una lista de pilotos o {"drivers": [...]} (el formato de
  data/helmets/designs-*.json sirve tal cual). Se puede pasar un fichero de trabajo propio con diseños modificados.
--designs: solo esos ids (por defecto, todos los del fichero).
Por defecto se pinta cada diseño en la carcasa de cada época que tocan sus años (helmet-shells.json, la misma regla que
build_assets.py helmets); --first-shell solo la primera; --shell fuerza una.
--compare: imagen o carpeta de fotos de referencia (jpg/png/webp); si la carpeta tiene subcarpetas con el id de un
  diseño, cada diseño usa la suya. Van en la fila "real", encima de las filas "ours". Las fotos se miran y no se copian:
  deben estar fuera del repo versionado (p. ej. tools/assets/.cache/helmet-fidelity/refs/, ignorada por git).

Salida en --out: <designId>.<época>.<vista>.png (side-left, side-right, front, rear, top, front34),
<designId>.livery.png (textura nominal con la rejilla de zonas de DESIGN-SCHEMA.md) y <designId>.sheet.png (hoja con
título, fila real y una fila por época). Las vistas están en tools/assets/helmet-preview.json.

Aislamiento: cada ejecución trabaja en una carpeta temporal propia dentro de --out (se borra al acabar salvo
--keep-work), abre las bases <época>.lod0.blend de tools/assets/.cache/helmet-base/ solo para leer y lanza su propio
Blender (--factory-startup). Treinta ejecuciones a la vez con --out distintos no se pisan.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DATA = ROOT / "overcut/frontend/src/modules/overcutManager/data"
BASE_DIR = HERE / ".cache" / "helmet-base"
BLENDER = os.environ.get("BLENDER_BIN", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}


def arg(args, name, default=None):
    return args[args.index(name) + 1] if name in args else default


def load_drivers(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict) and "drivers" in data:
        return data["drivers"]
    if isinstance(data, dict):
        return [data]
    return data


def variants(design, shells):
    """Épocas que toca el diseño (como build_assets.helmet_variants)."""
    out = []
    for shell in shells:
        lo, hi = max(design["from"], shell["from"]), min(design["to"], shell["to"])
        if lo <= hi:
            out.append((shell, lo, hi))
    return out


def strip_colour(design, spec, livery):
    """Franja de la visera como build_assets.py: la del diseño o, con Zylon obligatorio, la por defecto."""
    return design.get("visorStrip") or (livery["parts"]["zylonDefault"] if spec["visor"]["zylonStrip"] else None)


def livery_with_grid(img, livery):
    """Textura nominal con las líneas de v de DESIGN-SCHEMA.md (0,35 / 0,6 / 0,85) y la abertura, para leer posiciones."""
    img = img.convert("RGB").copy()
    draw = ImageDraw.Draw(img)
    w, h = img.size
    ap = livery["apertureNominal"]
    for v in (0.25, 0.5, 0.75):
        draw.line([(0, (1 - v) * h), (w, (1 - v) * h)], fill=(90, 90, 90), width=1)
    for v in (ap["vBottom"], ap["vTop"], 0.85):
        draw.line([(0, (1 - v) * h), (w, (1 - v) * h)], fill=(255, 0, 255), width=2)
    for u in (0.25, 0.5, 0.75):
        draw.line([(u * w, 0), (u * w, h)], fill=(90, 90, 90), width=1)
    draw.rectangle([(0.5 - ap["uHalf"]) * w, (1 - ap["vTop"]) * h, (0.5 + ap["uHalf"]) * w, (1 - ap["vBottom"]) * h],
                   outline=(255, 0, 0), width=2)
    font = ImageFont.load_default(size=max(12, h // 40))
    for label, x in (("nuca", 0.0), ("dcho", 0.25), ("frente", 0.5), ("izdo", 0.75)):
        draw.text((x * w + 4, 4), label, fill=(255, 0, 255), font=font)
    for v in (ap["vBottom"], ap["vTop"], 0.85):
        draw.text((4, (1 - v) * h + 2), f"v {v}", fill=(255, 0, 255), font=font)
    return img


def references(compare, design_id):
    if not compare:
        return []
    p = Path(compare)
    if p.is_file():
        return [p]
    sub = p / design_id
    folder = sub if sub.is_dir() else p
    return sorted(q for q in folder.iterdir() if q.is_file() and q.suffix.lower() in IMAGE_EXT)


def fit(img, cell, bg):
    img = img.convert("RGB")
    img.thumbnail((cell, cell))
    tile = Image.new("RGB", (cell, cell), bg)
    tile.paste(img, ((cell - img.width) // 2, (cell - img.height) // 2))
    return tile


def sheet(title, real, rows, views, cell, path):
    font = ImageFont.load_default(size=16)
    small = ImageFont.load_default(size=13)
    label_w, head = 130, 34
    cols = len(views) + 1
    n_rows = len(rows) + (1 if real else 0)
    img = Image.new("RGB", (label_w + cell * cols, head + 20 + (cell + 20) * n_rows), (30, 32, 36))
    draw = ImageDraw.Draw(img)
    draw.text((8, 8), title, fill=(240, 240, 240), font=font)
    y = head
    if real:
        draw.text((8, y + 20 + cell // 2), "real", fill=(255, 210, 90), font=font)
        for c, ref in enumerate(real[:cols]):
            img.paste(fit(Image.open(ref), cell, (255, 255, 255)), (label_w + c * cell, y + 20))
            draw.text((label_w + c * cell + 4, y + 2), ref.name[:40], fill=(200, 200, 200), font=small)
        y += cell + 20
    for label, prefix, texture in rows:
        draw.text((8, y + 20 + cell // 2), label, fill=(140, 220, 255), font=font)
        for c, view in enumerate(views):
            p = Path(f"{prefix}.{view}.png")
            draw.text((label_w + c * cell + 4, y + 2), view, fill=(200, 200, 200), font=small)
            if p.exists():
                img.paste(fit(Image.open(p), cell, (30, 32, 36)), (label_w + c * cell, y + 20))
        draw.text((label_w + len(views) * cell + 4, y + 2), "livery (u, v)", fill=(200, 200, 200), font=small)
        img.paste(fit(Image.open(texture), cell, (30, 32, 36)), (label_w + len(views) * cell, y + 20))
        y += cell + 20
    img.save(path)
    return path


def base_is_current(base_dir):
    """Aviso si las bases no corresponden a los datos y scripts actuales (las rehace build_assets.py helmets)."""
    try:
        sys.path.insert(0, str(HERE))
        import build_assets  # noqa: E402
        shells = json.loads((ROOT / build_assets.HELMETS["shells"]).read_text(encoding="utf-8"))
        base_cfg = json.loads((ROOT / build_assets.HELMETS["base"]).read_text(encoding="utf-8"))
        livery = json.loads((ROOT / build_assets.HELMETS["livery"]).read_text(encoding="utf-8"))
        key = build_assets._digest(base_cfg, shells, livery, *build_assets.HELMET_BASE_SCRIPTS)
        key_file = base_dir / "base-key.txt"
        return key_file.exists() and key_file.read_text(encoding="utf-8").strip() == key
    except Exception:  # noqa: BLE001
        return None


def main():
    args = sys.argv[1:]
    if "--drivers-file" not in args or "--out" not in args:
        raise SystemExit(__doc__)
    t0 = time.time()
    out = Path(arg(args, "--out")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((HERE / "helmet-preview.json").read_text(encoding="utf-8"))
    size = int(arg(args, "--size", cfg["size"]))
    base_dir = Path(arg(args, "--base-dir", BASE_DIR)).resolve()
    wanted = set(arg(args, "--designs").split(",")) if "--designs" in args else None
    forced = arg(args, "--shell")
    compare = arg(args, "--compare")

    sys.path.insert(0, str(HERE))
    import helmet_livery  # noqa: E402
    livery = helmet_livery.load_livery()
    shells = json.loads((DATA / "helmet-shells.json").read_text(encoding="utf-8"))["shells"]
    spec_by_id = {s["id"]: s for s in shells}
    base_cfg = json.loads((DATA / "helmet-base.json").read_text(encoding="utf-8"))
    lod = cfg["sheet"]["lod"]
    current = base_is_current(base_dir)
    if current is False:
        print(f"aviso: las bases de {base_dir} no corresponden a los datos o scripts actuales "
              "(build_assets.py helmets las rehace)", file=sys.stderr)

    work = Path(tempfile.mkdtemp(prefix=".work-", dir=out))
    try:
        items, plan = [], []
        for driver in load_drivers(arg(args, "--drivers-file")):
            for design in driver["designs"]:
                if wanted and design["id"] not in wanted:
                    continue
                t = time.time()
                texture = work / f"{design['id']}.png"
                helmet_livery.render(design, livery, livery["texture"]["size"]).save(texture)
                grid = out / f"{design['id']}.livery.png"
                livery_with_grid(Image.open(texture), livery).save(grid)
                if forced:
                    vs = [(spec_by_id[forced], design["from"], design["to"])]
                else:
                    vs = variants(design, shells)
                    if "--first-shell" in args:
                        vs = vs[:1]
                if not vs:
                    print(f"{design['id']}: ningún año cae en una carcasa", file=sys.stderr)
                    continue
                rows = []
                for spec, lo, hi in vs:
                    blend = base_dir / f"{spec['id']}.{lod}.blend"
                    if not blend.exists():
                        raise SystemExit(f"falta la base {blend} (build_assets.py helmets o blender/prepare_helmet_base.py)")
                    prefix = out / f"{design['id']}.{spec['id']}"
                    items.append({"blend": str(blend), "shell": spec["id"], "designId": design["id"], "texture": str(texture),
                                  "finish": design.get("finish", "gloss"), "visorTint": design.get("visorTint", "clear"),
                                  "visorStripColour": strip_colour(design, spec, livery), "out": str(prefix)})
                    rows.append((f"ours {spec['id']}\n{lo}-{hi}", prefix, grid))
                plan.append((driver, design, rows, time.time() - t))
        if not items:
            raise SystemExit("ningún diseño que pintar")
        job = work / "job.json"
        job.write_text(json.dumps({"livery": str(DATA / "helmet-livery.json"), "names": base_cfg["materials"]["names"],
                                   "size": size, "views": cfg["views"], "studio": cfg["studio"], "items": items}, indent=1),
                       encoding="utf-8")
        log = work / "blender.log"
        t_blender = time.time()
        cmd = [BLENDER, "-b", "--factory-startup", "--python-exit-code", "1",
               "--python", str(HERE / "blender" / "preview_helmet.py"), "--", str(job)]
        with open(log, "w", encoding="utf-8", errors="replace") as handle:
            result = subprocess.run(cmd, stdout=handle, stderr=subprocess.STDOUT, cwd=str(work))
        if result.returncode != 0:
            keep = out / "blender-error.log"
            shutil.copy(log, keep)
            raise SystemExit(f"Blender falló (ver {keep})")
        blender_s = time.time() - t_blender
        per_item = blender_s / len(items)
        for driver, design, rows, prep in plan:
            refs = references(compare, design["id"])[: cfg["sheet"]["maxReal"]]
            title = (f"{design['id']}  {driver.get('name', driver.get('driverId', ''))}  {design['from']}-{design['to']}"
                     f"{'  race ' + design['race'] if design.get('race') else ''}  conf {design.get('confidence')}"
                     f"{'  FALLBACK' if design.get('fallback') else ''}  visorStrip {design.get('visorStrip')}")
            path = sheet(title, refs, rows, list(cfg["views"]), cfg["sheet"]["cell"], out / f"{design['id']}.sheet.png")
            print(f"{path}  ({prep + per_item * len(rows):.1f} s)")
        print(f"{len(plan)} diseños, {len(items)} cascos en {time.time() - t0:.1f} s (Blender {blender_s:.1f} s)")
    finally:
        if "--keep-work" not in args:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
