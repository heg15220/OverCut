"""Hoja de contactos de una secuencia de capturas (PISTA-FLUIDA PF-1; revisión de la app).

    python tools/assets/contact_sheet.py <carpeta> <patrón glob> <salida.jpg> [--every 3] [--cols 4] [--width 480] [--last n]

Toma una de cada `every` capturas que casan con el patrón (en orden de nombre), las reduce a `width` px y las pone en
una rejilla de `cols` columnas con su nombre corto encima. Solo lee las capturas y escribe la hoja.
"""
import glob
import re
import os
import sys

from PIL import Image, ImageDraw


def main():
    folder, pattern, out = sys.argv[1:4]
    opts = {"every": 3, "cols": 4, "width": 480, "last": 0}
    args = sys.argv[4:]
    for k in range(0, len(args), 2):
        opts[args[k].lstrip("-")] = int(args[k + 1])
    # In the order of the trailing number of the name (the burst index), not of the text.
    files = sorted(glob.glob(os.path.join(folder, pattern)), key=lambda f: int(re.findall(r"(\d+)\.[a-z]+$", f)[0]) if re.findall(r"(\d+)\.[a-z]+$", f) else 0)
    if opts["last"]:
        files = files[-opts["last"]:]
    files = files[:: opts["every"]]
    if not files:
        raise SystemExit("no files")
    w = opts["width"]
    first = Image.open(files[0])
    h = int(first.height * w / first.width)
    cols = opts["cols"]
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * w, rows * (h + 18)), (12, 16, 28))
    draw = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        img = Image.open(f).convert("RGB").resize((w, h))
        x, y = (i % cols) * w, (i // cols) * (h + 18)
        sheet.paste(img, (x, y + 18))
        draw.text((x + 4, y + 3), os.path.basename(f).split("-")[-2] + "-" + os.path.basename(f).split("-")[-1].split(".")[0], fill=(230, 230, 230))
    sheet.save(out, quality=85)
    print(out, len(files))


if __name__ == "__main__":
    main()
