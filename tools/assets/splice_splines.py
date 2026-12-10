"""Rehace en data/splines.json solo las splines pedidas, con las mismas reglas que `build_assets.py splines`
(engine_spline), y deja las demás tal cual están versionadas (QUALI-DRIVERS Q-SIM b; RF-3D-03).

`build_assets.py splines` reescribe todas desde la caché; si la caché de otras splines no coincide con lo
versionado (grid-height.md §4: la calle de Melbourne), las cambiaría sin querer. Uso, con la misma caché que la
etapa circuits que las rehízo (OVERCUT_ASSETS_CACHE / OVERCUT_ASSETS_PUBLIC):

    python tools/assets/splice_splines.py sepang-1 silverstone-7 spa-francorchamps-2
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_assets as B  # noqa: E402


def main(ids):
    path = B.ROOT / B.CONFIG["engineSplines"]
    current = json.loads(path.read_text(encoding="utf-8"))
    engine = current["splines"]
    for sid in ids:
        item = next(c for c in B.CONFIG["circuits"] if c["splineId"] == sid)
        data = json.loads((B.CACHE / "splines" / f"{sid}.json").read_text(encoding="utf-8"))
        engine[sid] = B.engine_spline(item, data)
        B.log("spline del motor", sid, "rehecha")
    B.write_engine_splines(engine)


if __name__ == "__main__":
    main(sys.argv[1:])
