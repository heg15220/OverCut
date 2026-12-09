"""HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 test 5): build_assets.py with the STAGES dict accepts the same stages and
runs them in the same order as the old tuple and chain of `if`s, for every subset of stages; and the cache follows
OVERCUT_ASSETS_CACHE / OVERCUT_ASSETS_OUT (§8.3).

    python -m unittest tools/assets/test_build_assets_stages.py      (from the repo root; no Blender, no network)
"""

import importlib
import itertools
import os
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

OLD_NAMES = ("cars", "heroes", "circuits", "splines", "manifest", "steering", "cockpit", "helmets")
# Stages added after the first ones (HUD-PIT packages in their holes, gridroom, safetycar): never run by default, only when asked.
PACKAGE_STAGES = ("flaps", "pitlane", "crew", "crowd", "tyres", "gridroom", "safetycar")


def old_order(args):
    """The order main() ran the stages in before HP-0 (copied from its chain of ifs)."""
    stages = [a for a in args if a in OLD_NAMES] or ["cars", "circuits", "manifest"]
    out = []
    if "circuits" in stages:
        out.append("circuits")
    if "cars" in stages:
        out.append("cars")
    elif "heroes" in stages:
        out.append("heroes")
    for name in ("steering", "cockpit", "helmets"):
        if name in stages:
            out.append(name)
    if "manifest" in stages:
        out.append("manifest")
    elif "splines" in stages:
        out.append("splines")
    return out


class StagesTest(unittest.TestCase):
    def setUp(self):
        import build_assets  # noqa: E402

        self.mod = importlib.reload(build_assets)

    def test_same_stage_names(self):
        # The packages of wave 1 add their own stage in their hole (HP-3 flaps, HP-4 pitlane, HP-5 crew).
        self.assertEqual(sorted(n for n in self.mod.STAGES if n not in PACKAGE_STAGES), sorted(OLD_NAMES))

    def test_tyres_runs_only_when_asked_after_flaps(self):
        # Neumáticos (RF-SIM-03): solo pedido, después de flaps (parte de su LOD0) y antes de manifest; lod_source lo
        # prefiere a los alerones y al volante.
        self.assertNotIn("tyres", self.mod.stages_to_run([]))
        self.assertEqual(self.mod.stages_to_run(["manifest", "tyres", "flaps"]), ["flaps", "tyres", "manifest"])
        self.assertEqual(self.mod.TYRES.name, "tyres")

    def test_crowd_runs_only_when_asked_before_manifest(self):
        # Público en las gradas: solo pedido, después de circuits (lee sus GLB preparados) y antes de manifest.
        self.assertNotIn("crowd", self.mod.stages_to_run([]))
        self.assertEqual(self.mod.stages_to_run(["manifest", "crowd", "circuits"]), ["circuits", "crowd", "manifest"])

    def test_crew_runs_only_when_asked_after_helmets(self):
        # HUD-PIT HP-5 (§6.3): `crew` only on its own request, after helmets (it reuses the helmet base) and before manifest.
        self.assertNotIn("crew", self.mod.stages_to_run([]))
        self.assertEqual(self.mod.stages_to_run(["manifest", "crew", "helmets"]), ["helmets", "crew", "manifest"])

    def test_hp4_pitlane_stage(self):
        # HUD-PIT HP-4 (§5.2 layer 1, §8.1): pitlane right after circuits (it reads its prepared GLBs) and before
        # manifest/splines (which write data/splines.json from it); never in the default run.
        self.assertEqual(self.mod.stages_to_run(["splines", "pitlane"]), ["pitlane", "splines"])
        self.assertEqual(self.mod.stages_to_run(["manifest", "pitlane", "circuits"]), ["circuits", "pitlane", "manifest"])
        self.assertNotIn("pitlane", self.mod.stages_to_run([]))
        self.assertEqual(self.mod.PITLANE.name, "pitlane")

    def test_same_order_for_every_subset(self):
        for k in range(len(OLD_NAMES) + 1):
            for subset in itertools.combinations(OLD_NAMES, k):
                for args in (list(subset), list(reversed(subset)) + ["--force", "--only", "x"]):
                    self.assertEqual(self.mod.stages_to_run(args), old_order(args), args)

    def test_package_holes_on_their_own_lines(self):
        source = (HERE / "build_assets.py").read_text(encoding="utf-8")
        for hole in ("# HP-3: flaps", "# HP-4: pitlane", "# HP-5: crew"):
            self.assertEqual(sum(1 for line in source.splitlines() if line.strip() == hole), 1, hole)

    def test_list_stages_smoke(self):
        out = subprocess.run([sys.executable, str(HERE / "build_assets.py"), "--list-stages", "manifest", "cars", "steering"], capture_output=True, text=True, check=True)
        self.assertEqual(out.stdout.split(), ["cars", "steering", "manifest"])

    def test_cache_env(self):
        env = dict(os.environ, OVERCUT_ASSETS_CACHE=str(HERE / "x-cache"), OVERCUT_ASSETS_OUT=str(HERE / "x-out"))
        code = "import build_assets as b; print(b.CACHE.name, b.RAW.parent.name, b.OUT.name, b.CARS_IN.parent.name, Path(b.KTX_BIN).parent.parent.name, b.GEO.parent.parent.name)"
        out = subprocess.run([sys.executable, "-c", "from pathlib import Path; " + code], capture_output=True, text=True, check=True, cwd=HERE, env=env)
        self.assertEqual(out.stdout.split(), ["x-cache", "x-cache", "x-out", "x-out", "x-cache", "x-cache"])


if __name__ == "__main__":
    unittest.main()
