"""Read the Studio 2 position guides for earlier exports.

Only used for archived paint masks originally exported with the 06a6ec9bd
recipes. Keep the current CAD, scale, material and geometry modules. The
modern paint namespace in this revision predates the later nose UV remap.
"""
from functools import lru_cache
import importlib
import io
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

REVISION = '06a6ec9bdcd657bca3ca8ffff6e853fbf30fb5af'
STUDIO2_GUIDES = frozenset("""
2015-ferrari-sf15-t
2015-force-india-vjm08
2015-marussia-mr03b
2015-mclaren-mp4-30
2015-mercedes-f1-w06
2015-red-bull-rb11
2015-williams-fw37
2016-ferrari-sf16-h
2016-mercedes-f1-w07
2016-renault-rs16
2016-williams-fw38
2017-ferrari-sf70h
2017-mercedes-f1-w08
2017-red-bull-rb13
2017-renault-rs17
2017-sauber-c36
2017-williams-fw40
2018-force-india-vjm11
2018-mercedes-f1-w09
2018-williams-fw41
2019-alfa-romeo-c38
2019-haas-vf-19
2019-mclaren-mcl34
2019-mercedes-f1-w10
2019-racing-point-rp19
2019-renault-rs19
2019-williams-fw42
2020-alfa-romeo-c39
2020-alphatauri-at01
2020-ferrari-sf1000
2020-haas-vf-20
2020-racing-point-rp20
2020-red-bull-rb16
2020-renault-rs20
2020-williams-fw43
2021-alfa-romeo-c41
2021-alphatauri-at02
2021-aston-martin-amr21
2021-ferrari-sf21
2021-haas-vf-21
2021-williams-fw43b
""".split())


@lru_cache(maxsize=1)
def archive():
    # Resolve relative to the project, even when running from another cwd.
    folder = Path(__file__).resolve().parents[3]
    prefix = 'tools/assets/formula/paint/modern/'
    packed = subprocess.run(
        ['git', 'archive', '--format=zip', REVISION, prefix],
        cwd=folder, check=True, stdout=subprocess.PIPE).stdout
    return {entry.filename.removeprefix('tools/assets/'): z.read(entry)
            for z in [ZipFile(io.BytesIO(packed))] for entry in z.infolist()
            if entry.filename.startswith(prefix) and entry.filename.endswith('.py')
            and entry.filename != prefix+'bodywork.py' and '..' not in entry.filename}


def select(path):
    import custom
    custom.studio.cache_clear()
    for name in list(sys.modules):
        if name == 'paint' or name.startswith('paint.'):
            del sys.modules[name]
    if path:
        sys.path.insert(0, str(path))
    importlib.invalidate_caches()


class PreviousGuides:
    """Process-local import path. Never write into the original paint tree."""
    def __init__(self):
        self.temp = None
        self.active = False

    def switch(self, active):
        if self.active == active:
            return
        if active:
            if not self.temp:
                self.temp = TemporaryDirectory(prefix='studio2-')
                for file, data in archive().items():
                    target = Path(self.temp.name) / file
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)
            select(Path(self.temp.name) / 'formula')
        else:
            sys.path.remove(str(Path(self.temp.name) / 'formula'))
            select(None)
        self.active = active


previous = PreviousGuides()
