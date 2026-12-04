"""Instala MPFB 2 (MakeHuman plugin for Blender) solo para el pipeline (ADR-001, SRS §3.3/§7.3, RF-3D-06).

Uso:  python tools/assets/setup_mpfb.py [--force]

Descarga la versión fijada en data/helmet-shells.json `driver.generator` (archiveUrl + sha256, de
extensions.blender.org), comprueba el sha256 y la instala con `blender --command extension install-file` en un perfil
de usuario de Blender propio del repo: tools/assets/.cache/mpfb/blender-user (variable BLENDER_USER_RESOURCES). Así
no toca el Blender del usuario y la build es repetible. build_assets.py helmets lo llama solo si falta.

Licencias: el código de MPFB es GPL-3.0-or-later y se queda aquí (nunca se copia al juego ni al repo); de él solo
salen al GLB la malla base hm08, los targets y los pesos del rig, que son CC0 (registro en manager-helmets.json
`driverBase` y docs/manager/helmets/SOURCES.md).
"""

import hashlib
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
CACHE = HERE / ".cache"
MPFB_DIR = CACHE / "mpfb"
USER_RESOURCES = MPFB_DIR / "blender-user"
BLENDER = os.environ.get("BLENDER_BIN", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
SHELLS = ROOT / "overcut/frontend/src/modules/overcutManager/data/helmet-shells.json"


def generator():
    return json.loads(SHELLS.read_text(encoding="utf-8"))["driver"]["generator"]


def installed_version():
    manifest = USER_RESOURCES / "extensions" / "user_default" / "mpfb" / "blender_manifest.toml"
    if not manifest.exists():
        return None
    for line in manifest.read_text(encoding="utf-8").splitlines():
        if line.startswith("version"):
            return line.split("=", 1)[1].strip().strip('"')
    return None


def env():
    out = dict(os.environ)
    out["BLENDER_USER_RESOURCES"] = str(USER_RESOURCES)
    return out


def ensure(force=False):
    """Deja MPFB instalado en la versión fijada; devuelve el entorno para lanzar Blender con él."""
    gen = generator()
    if not force and installed_version() == gen["version"]:
        return env()
    MPFB_DIR.mkdir(parents=True, exist_ok=True)
    archive = MPFB_DIR / Path(gen["archiveUrl"]).name
    if not archive.exists() or hashlib.sha256(archive.read_bytes()).hexdigest() != gen["sha256"]:
        print(f"[mpfb] descargando {gen['archiveUrl']}", flush=True)
        request = urllib.request.Request(gen["archiveUrl"], headers={"User-Agent": "overcut-assets-pipeline"})
        with urllib.request.urlopen(request) as response:
            archive.write_bytes(response.read())
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    if digest != gen["sha256"]:
        raise SystemExit(f"[mpfb] {archive} no coincide con el sha256 fijado ({digest} != {gen['sha256']})")
    print(f"[mpfb] instalando MPFB {gen['version']} en {USER_RESOURCES}", flush=True)
    result = subprocess.run([BLENDER, "-b", "--factory-startup", "--command", "extension", "install-file", "-r", "user_default",
                             "-e", str(archive)], env=env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                            encoding="utf-8", errors="replace")
    if result.returncode != 0 or installed_version() != gen["version"]:
        raise SystemExit(f"[mpfb] la instalación falló ({result.returncode}):\n{result.stdout[-2000:]}")
    return env()


if __name__ == "__main__":
    ensure("--force" in sys.argv)
    print(f"[mpfb] listo: MPFB {installed_version()} (BLENDER_USER_RESOURCES={USER_RESOURCES})")
