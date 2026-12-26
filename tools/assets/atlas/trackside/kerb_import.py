"""RF-3D-02 RNF-07 SRS 7.2. Merge kerb findings into the palette and the kerb sheets.

python trackside/kerb_import.py findings.json [...]

Hue goes to data/balance/atlas-kerbs.json, one row per layout, present or historic. Block length,
profile, exit colours, ground tones and sources go to trackside/kerb_sheets.json. A finding without
stripes keeps the palette it had, unless the photographs show bare concrete.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PALETTE = HERE.parents[3]/"overcut/frontend/src/modules/overcutManager/data/balance/atlas-kerbs.json"
SHEETS = HERE/"kerb_sheets.json"
HEX = re.compile(r"#[0-9a-f]{6}")
BARE = "#b4b0a5"   # as trackside/edges.py
RAISED = ("raised", "sawtooth", "sausage")


def rgb(tone):
    if not HEX.fullmatch(tone.lower()):
        raise ValueError(f"not a colour: {tone}")
    return [int(tone[k:k+2], 16) for k in (1, 3, 5)]


def sheet(row):
    out = {}
    if row.get("blockM"):
        out["blockM"] = min(3.2, max(.4, float(row["blockM"])))
    profile = str(row.get("profile") or "")
    if any(word in profile for word in RAISED):
        out["profile"] = next(word for word in RAISED if word in profile)
    if row.get("pattern") == "triangles":
        out["pattern"] = "triangles"
    if row.get("bands"):
        out["bands"] = row["bands"]
    if row.get("exitStripes"):
        out["exitStripes"] = [t.lower() for t in row["exitStripes"]]
    if row.get("unpainted"):
        out["bare"] = True
    trap = row.get("gravel") or {}
    if trap.get("tone"):
        out["gravel"] = trap["tone"].lower()
    if row.get("grass"):
        out["grass"] = row["grass"].lower()
    for key in ("exitStripes", "gravel", "grass"):
        for tone in out.get(key, []) if isinstance(out.get(key), list) else [out[key]] if key in out else []:
            rgb(tone)
    out["confidence"] = row["confidence"]
    urls = [s if isinstance(s, str) else s.get("url") or s.get("page") for s in row.get("sources") or []]
    out["sources"] = [u for u in urls if u]
    return out


def main(paths):
    palette = json.loads(PALETTE.read_text(encoding="utf-8"))
    sheets = json.loads(SHEETS.read_text(encoding="utf-8")) if SHEETS.exists() else {}
    for path in paths:
        for i, row in json.loads(Path(path).read_text(encoding="utf-8")).items():
            if row["confidence"] == "NV":
                continue
            if not row.get("sources"):
                raise ValueError(f"{i} has no source")
            if row.get("stripes"):
                palette["venues"][i] = dict(stripes=[rgb(t) for t in row["stripes"]], confidence=row["confidence"])
            elif row.get("unpainted"):
                palette["venues"][i] = dict(stripes=[rgb(BARE)], confidence=row["confidence"])
            sheets[i] = sheet(row)
    rows = sorted(palette["venues"].items(), key=lambda kv: int(kv[0]))
    head = {k: v for k, v in palette.items() if k != "venues"}
    text = "{\n"+"".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n" for k, v in head.items())
    text += '  "venues": {\n'+",\n".join(f"    {json.dumps(k)}: {json.dumps(v)}" for k, v in rows)+"\n  }\n}\n"
    PALETTE.write_text(text, encoding="utf-8", newline="\n")
    body = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in sorted(sheets.items(), key=lambda kv: int(kv[0])))
    SHEETS.write_text("{\n"+body+"\n}\n", encoding="utf-8", newline="\n")
    print(len(palette["venues"]), "palettes,", len(sheets), "sheets")


if __name__ == "__main__":
    main(sys.argv[1:])
