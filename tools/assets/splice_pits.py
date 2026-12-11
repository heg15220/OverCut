"""Rehace en data/splines.json solo la calle de boxes (`pit`) de las splines pedidas, con las mismas reglas que
`build_assets.py splines` (engine_spline: la calle revisada de la etapa pitlane, review.pit, o la automática / la
procedural), y deja todo lo demás tal cual está versionado (PISTA-FLUIDA PF-1; RF-3D-03, RF-SIM-12).

`splice_splines.py` rehace la spline entera; si la caché de pista (track.json, parrilla) no coincide con lo
versionado, cambiaría también anchuras o la parrilla sin querer. Uso, con la caché de la etapa pitlane que las rehízo
(OVERCUT_ASSETS_CACHE):

    python tools/assets/splice_pits.py montreal-6 monaco-6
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
        fresh = B.engine_spline(item, data)
        if fresh.get("pit"):
            engine[sid]["pit"] = fresh["pit"]
        else:
            engine[sid].pop("pit", None)
        B.log("calle del motor", sid, "rehecha", "(procedural)" if not fresh.get("pit") else "")
    B.write_engine_splines(engine)


if __name__ == "__main__":
    main(sys.argv[1:])
