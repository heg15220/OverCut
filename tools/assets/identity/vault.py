"""Private, restorable car backup. SRS §3.3/7.2 RF-3D-01/02/05/06, RNF-04."""
import argparse
import hashlib
import json
import shutil
import subprocess
from collections import Counter
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
ASSETS = HERE.parent
CACHE = ASSETS / '.cache'
WORK = CACHE / 'identity'
BASE = REPO / 'overcut/frontend'
WEB = BASE / 'public/manager-assets'
DATA = BASE / 'src/modules/overcutManager/data'
OUT = REPO / 'outputs/OverCut-Libreas-20261229'
BACKUP = OUT / 'backup'
INDEX = BACKUP / 'inventory.json'
ADDENDUM = BACKUP / 'external-sources.json'

# The delivery is tied to this inventory. Refuse a different set of source
# hashes (e.g. a previous release mixed with part of the current fleet).
SEALS = {
    INDEX: '5871b0881c4ca045cc172e45b298bb7ef800b05a1cf14bcaeb428c5213a6c137',
    ADDENDUM: '8680b66c8279fa0f4a4366167d05d36bb41e566803400f23007521e85a2ba5f0',
    BACKUP/'SHA256SUMS.txt': '653bb95e975309d491214ca533831b8d57a451ef0d26a2abe45413fc360f5987',
}

def sha(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()

def read(path):
    return json.loads(path.read_bytes())

def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(path.suffix + '.part')
    part.write_bytes(content)
    part.replace(path)

def rel(path):
    return path.relative_to(REPO).as_posix()

def backup_files():
    for path in (WEB / 'cars').rglob('*'):
        if path.suffix not in ('.glb', '.png', '.webp'):
            continue
        sub = path.relative_to(WEB / 'cars').parts[0]
        yield path, sub if sub in ('formula', 'own') else 'external'
    for path in (WEB / 'thumbs').rglob('*.png'):
        yield path, 'previews'
    for path in (CACHE / 'raw').glob('coches-*/**/*'):
        if path.is_file():
            yield path, 'sources'
    for path in (CACHE / 'split').rglob('*'):
        if path.is_file() and path.suffix in ('.glb', '.png', '.json'):
            yield path, 'split'
    for path in (REPO / 'outputs/OverCut-F1-1988-2026').rglob('*.glb'):
        yield path, 'studio'
    for path in (CACHE / 'formula/build').glob('*/*.glb'):
        yield path, 'editable'
    for path in (CACHE / 'formula/build').glob('*/web/*.glb'):
        yield path, 'web_source'
    for name in ('manager-assets', 'formula-assets', 'own-car', 'car-tyres', 'car-flaps',
                 'car-frontwing', 'car-steering', 'car-cockpit', 'balance/tyre-markings'):
        yield DATA / (name + '.json'), 'metadata'
    for path in (ASSETS / 'provenance.json', ASSETS / 'assets.config.json',
                 ASSETS / 'formula/catalog.json', ASSETS / 'formula/primary.json'):
        yield path, 'metadata'

def one(item):
    path, kind = item
    target = BACKUP / rel(path)
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        part = target.with_suffix(target.suffix + '.part')
        shutil.copyfile(path, part)
        part.replace(target)
    digest = sha(path)
    if path.samefile(target) or digest != sha(target):
        raise RuntimeError(f'Cannot verify independent copy {path}')
    return dict(path=rel(path), group=kind, size=path.stat().st_size, sha256=digest)

def backup():
    if INDEX.exists():
        raise FileExistsError('Backup already sealed. Use verify.')
    files = sorted(backup_files())
    if not files or len({p for p,k in files}) != len(files):
        raise ValueError('Check backup scope')
    total = sum(p.stat().st_size for p,k in files)
    need = sum(p.stat().st_size for p,k in files if not (BACKUP / rel(p)).exists())
    print(len(files), 'files', total, 'bytes', flush=True)
    if shutil.disk_usage(REPO).free < need:
        raise OSError('Insufficient space for backup')
    entries = []
    with ThreadPoolExecutor(4) as pool:
        for i, record in enumerate(pool.map(one, files)):
            entries.append(record)
            if (i+1) % 500 == 0:
                print(i+1,record['group'],flush=True)
    revision = subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO).decode().strip()
    rows = {r['path']:r for r in entries}
    for model in read(DATA / 'manager-assets.json')['cars']:
        for lod in model['lods'] + ([model['hero']] if model.get('hero') else []):
            path = rel(WEB/lod['file'])
            if path not in rows:
                raise FileNotFoundError(path)
    write(BACKUP/'SHA256SUMS.txt', ''.join(f"{e['sha256']}  {e['path']}\n" for e in entries).encode())
    write(INDEX, json.dumps(dict(revision=revision,files=entries),indent=2).encode())
    print(Counter(r['group'] for r in entries),sha(INDEX),flush=True)

def validate(entry):
    path = BACKUP / entry['path']
    if (path.resolve()!=path or not path.is_relative_to(BACKUP) or path.stat().st_nlink!=1
            or path.stat().st_size != entry['size'] or sha(path) != entry['sha256']):
        raise RuntimeError(f'Corrupt backup {path}')

def inventory():
    for path, digest in SEALS.items():
        if sha(path)!=digest:
            raise ValueError(f'Unrecognised stock ledger {path}')
    entries=read(INDEX)['files']+read(ADDENDUM)
    if len(entries)!=len({r['path'].casefold() for r in entries}):
        raise ValueError('Duplicate stock entry')
    return {r['path']:r for r in entries}

def verify():
    entries=inventory()
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(validate, entries.values()))
    print(len(entries), 'verified', sum(r['size'] for r in entries.values()), 'bytes', sha(INDEX))
    return entries

def intermediates():
    """Keep the unsimplified colour sources of the external models as a separate addendum."""
    manifest = ADDENDUM
    if manifest.exists():
        raise FileExistsError(manifest)
    paths = sorted((CACHE/'out/cars').glob('*.glb'))
    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(one, ((path, 'external-unpacked') for path in paths)))
    write(manifest, json.dumps(rows, indent=2).encode())
    print(len(rows), sum(e['size'] for e in rows), sha(manifest))

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['backup','verify','intermediates'])
    globals()[parser.parse_args().action]()
