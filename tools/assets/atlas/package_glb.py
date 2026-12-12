"""RF-3D-01, RNF-03/04, §7.2. Package manifest-selected assets, ignoring stale local files."""
from hashlib import sha256
from pathlib import Path
import json
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[3]
FRONTEND = ROOT / "overcut/frontend"
PUBLIC = FRONTEND / "public"
CACHE = ROOT / "tools/assets/.cache/atlas-models"
DATA = FRONTEND / "src/modules/overcutManager/data"
MANIFEST = DATA / "atlasModels.json"
models = json.loads(MANIFEST.read_bytes())["models"]
catalog = json.loads((DATA / "atlasCatalog.json").read_bytes())
assert set(models) == {str(row["id"]) for row in catalog if row["available"]}

for web in (True, False):
    name = "OverCut-Atlas-" + ("Meshopt-KTX2" if web else "Blender-PNG") + ".zip"
    out = CACHE / name
    with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=3) as bundle:
        bundle.write(PUBLIC / "atlas-credits.txt", "atlas-credits.txt")
        bundle.write(DATA / "atlasCatalog.json", "atlasCatalog.json")
        if web:
            bundle.write(MANIFEST, "atlasModels.json")
        checksums = []
        for entry in models.values():
            path = Path(entry["path"])
            src = PUBLIC / "manager-assets" / path if web else CACHE / "masters" / path.name
            file = "manager-assets/" + path.as_posix() if web else "masters/" + path.name
            raw = src.read_bytes()
            digest = sha256(raw).hexdigest()
            assert raw[:4] == b"glTF" and int.from_bytes(raw[8:12], "little") == len(raw)
            if web:
                assert digest == entry["sha256"] and len(raw) == entry["bytes"] <= 60_000_000
            checksums.append(f"{digest}  {file}")
            bundle.writestr(file, raw)
        bundle.writestr("SHA256SUMS", "\n".join(checksums) + "\n")
    with ZipFile(out) as bundle:
        assert bundle.testzip() is None
        assert sum(n.endswith(".glb") for n in bundle.namelist()) == len(models)
    print(name, len(models), out.stat().st_size, sha256(out.read_bytes()).hexdigest(), flush=True)
