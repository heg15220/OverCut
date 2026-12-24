"""Build one street venue and look at it. At most four run at once.

python venues/city/studio.py 158 --out sheet.jpg [--at 120 860 | --count 6] [--eye x z h --aim x z h] [--no-build] [--width 640]
Exit code 1 and the end of the log when the build fails.
"""
import argparse, os, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parents[2]
BLENDER = os.environ.get("BLENDER_BIN", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")


class Slot:
    """A byte range lock: the system frees it if the process dies."""
    def __enter__(self):
        import msvcrt
        root = HERE.parent/".cache/atlas-stage/slots"
        root.mkdir(parents=True, exist_ok=True)
        while True:
            for i in range(4):
                f = open(root/f"{i}.lock", "a+b")
                f.seek(0)
                try:
                    msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                    self.file = f
                    return self
                except OSError:
                    f.close()
            time.sleep(1.5)

    def __exit__(self, *_):
        import msvcrt
        self.file.seek(0)
        msvcrt.locking(self.file.fileno(), msvcrt.LK_UNLCK, 1)
        self.file.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("id", type=int)
    p.add_argument("--no-build", action="store_true")
    a, view = p.parse_known_args()
    env = {**os.environ, "ATLAS_STAGE": "1", "ATLAS_REQUIRE_TERRAIN": "1"}
    with Slot():
        if not a.no_build:
            r = subprocess.run(["node", "compile.mjs", str(a.id), "--jobs=1", "--batch=1", "--to=blend"], cwd=HERE, env=env, capture_output=True, text=True, encoding="utf8", errors="replace")
            if "failures 0" not in r.stdout or r.returncode:
                logs = [Path(line.split("see ")[1].strip()) for line in (r.stdout+r.stderr).splitlines() if "see " in line]
                for log in logs[-1:]:
                    print(log.read_text("utf8", "replace")[-2600:])
                print(r.stdout[-600:], r.stderr[-600:])
                raise SystemExit(1)
        if view:
            r = subprocess.run([BLENDER, "-b", "-t", "4", "--factory-startup", "--python-exit-code", "1", "--python", "trackside/preview.py", "--", str(a.id), *view],
                               cwd=HERE, env=env, capture_output=True, text=True, encoding="utf8", errors="replace")
            print(r.stdout[-400:] if r.returncode == 0 else r.stdout[-1500:]+r.stderr[-2500:])
            raise SystemExit(r.returncode)


if __name__ == "__main__":
    main()
